// Cache-busting contract same as `bonbon-strategy-templates.js`: the sibling is imported with the `hacstag` of the
// resource URL; `bonbon-strategy.js` passes the tag in the fragment (`#`) so a marker never leaks into the module's
// search params and a plain (un-tagged) static import never loads a second, possibly stale copy of the utils module.
const resourceParams = new URL(import.meta.url).searchParams;
const queryTag = resourceParams.get('hacstag');
const fragmentTag = (() => {
  const fragment = new URL(import.meta.url).hash.slice(1);
  return fragment.startsWith('hacstag=') ? decodeURIComponent(fragment.slice('hacstag='.length)) : null;
})();
const hacstag = queryTag && queryTag !== 'undefined' ? queryTag : fragmentTag;

// Same as `bonbon-strategy-templates.js`: import the sibling with the `hacstag` (fragment carries it when the
// importing module was loaded through a hash URL), never untagged while a tag is known.
const { parseNameParts } = await import(
  hacstag ? `./bonbon-strategy-utils.js?hacstag=${hacstag}` : './bonbon-strategy-utils.js'
);

// Key on `hass` for the set of name warnings already logged; `Symbol.for` keeps it stable even if the module is
// loaded twice with different `hacstag` values, and non-string keys are never serialised or enumerated.
const NAME_WARNINGS = Symbol.for('bonbon.nameWarnings');

// Splits the part list of a `name_<parts>` (or `bonbon_name_<parts>`) label with the shared `parseNameParts`
// tokenizer. Returns null when the label is not a name label at all, and false when it looks like one but cannot be
// tokenised (`name_foo`, `name_`, `name_entity_unknown`), so the caller can warn and ignore it.
function parseNameLabel(label) {
  if (typeof label !== 'string') {
    return null;
  }
  const match = label.match(/^(?:bonbon_)?name_(.*)$/);
  if (!match) {
    return null;
  }
  return parseNameParts(match[1]);
}

// Picks the name label override for an entity: entity labels win over device labels, the first match in list order
// within each group. Warns once per invalid label; warns when several labels match at all.
function getNameLabelConfig(updatedEntity, entityLabels, deviceLabels, warn) {
  const matches = [];
  [...entityLabels, ...deviceLabels].forEach((label) => {
    const parsed = parseNameLabel(label);
    if (parsed === false) {
      warn(
        `🍬 Bonbon Strategy: ignoring invalid name label "${label}" ` +
          '(unknown part; use parent_device, device, area, floor, entity)',
      );
    } else if (parsed) {
      matches.push({ label, config: parsed });
    }
  });
  if (!matches.length) {
    return null;
  }
  if (matches.length > 1) {
    warn(
      `🍬 Bonbon Strategy: several name labels on "${updatedEntity.entity_id}" (${matches
        .map((m) => m.label)
        .sort()
        .join(', ')}); using "${matches[0].label}"`,
    );
  }
  return matches[0].config;
}

// Picks the registry id assigned through an `area_<id>` / `floor_<id>` label (or its `bonbon_` alias). Labels are
// overrides like the other label features, so a matching label wins over the registry placement. Entity labels win
// over device labels, the first match in list order wins, and an id missing from the registry is ignored with a
// console warning.
function getPlacementLabelId(entityId, labels, kind, registry, warn) {
  const pattern = new RegExp(`^(?:bonbon_)?${kind}_(.+)$`);
  const matches = [];
  labels.forEach((label) => {
    if (typeof label !== 'string') return;
    const match = label.match(pattern);
    if (!match) return;
    const id = match[1];
    if (!registry || !Object.prototype.hasOwnProperty.call(registry, id)) {
      warn(`🍬 Bonbon Strategy: ignoring unknown ${kind} label "${label}" on "${entityId}"`);
      return;
    }
    matches.push({ label, id });
  });
  if (!matches.length) {
    return undefined;
  }
  if (matches.length > 1) {
    warn(
      `🍬 Bonbon Strategy: several ${kind} labels on "${entityId}" (${matches
        .map((m) => m.label)
        .sort()
        .join(', ')}); using "${matches[0].label}"`,
    );
  }
  return matches[0].id;
}

export function createEntityApi(ctx = {}) {
  const context = {
    entities: ctx.entities || {},
    states: ctx.states || {},
    devices: ctx.devices || {},
    floors: ctx.floors || {},
    areas: ctx.areas || {},
    hass: ctx.hass || null,
    formatEntityName: ctx.formatEntityName || null,
  };

  // Capability-detect the HA 2026.11+ name formatter; older frontends fall back to the legacy friendly_name chain.
  // `hass` (or a bound `formatEntityName`) may come from the context or from the trailing argument of the runtime
  // `:hide()` resolve calls.
  const resolveFormatter = (hassOrFormatter) => {
    if (typeof hassOrFormatter === 'function') {
      return hassOrFormatter;
    }
    if (hassOrFormatter && typeof hassOrFormatter.formatEntityName === 'function') {
      return (stateObj, nameConfig) => hassOrFormatter.formatEntityName(stateObj, nameConfig);
    }
    if (typeof context.formatEntityName === 'function') {
      return context.formatEntityName;
    }
    if (context.hass && typeof context.hass.formatEntityName === 'function') {
      return (stateObj, nameConfig) => context.hass.formatEntityName(stateObj, nameConfig);
    }
    return null;
  };

  function prepareEntities(entities, states, devices, floors, areas, hassOrFormatter) {
    context.states = states || context.states;
    context.devices = devices || context.devices;
    context.floors = floors || context.floors;
    context.areas = areas || context.areas;
    if (hassOrFormatter && typeof hassOrFormatter.formatEntityName === 'function') {
      context.hass = hassOrFormatter;
    }
    const formatEntityName = resolveFormatter(hassOrFormatter);
    // Warn once per distinct name problem across the whole dashboard generation: `resolveEntities` re-prepares the
    // entity registry on every call and the template matcher builds a fresh entity API per selector, so the seen-set
    // is anchored on `hass` (a non-enumerable symbol, so never serialised and dropped with the `hass` object).
    const hassObj = hassOrFormatter && typeof hassOrFormatter.formatEntityName === 'function' ? hassOrFormatter : context.hass;
    let warnings;
    if (hassObj) {
      warnings = hassObj[NAME_WARNINGS] ??= new Set();
    } else {
      warnings = (context.warnings ??= new Set());
    }
    const warnOnce = (message) => {
      if (!warnings.has(message)) {
        warnings.add(message);
        console.warn(message);
      }
    };
    return Object.keys(entities).reduce((acc, entity_id) => {
      const originalEntity = entities[entity_id];
      const device = context.devices?.[originalEntity?.device_id];
      const entityLabels = originalEntity?.labels || [];
      const deviceLabels = device?.labels || [];
      const labels = [...entityLabels, ...deviceLabels];

      // `area_<id>` / `floor_<id>` labels are overrides: they win over the registry placement (as labels do for
      // names, colors, ordering and variants). Entity labels win over device labels, first match in list order.
      const area_id =
        getPlacementLabelId(entity_id, labels, 'area', context.areas, warnOnce) ||
        originalEntity?.area_id ||
        device?.area_id;
      const area_name = context.areas?.[area_id]?.name;
      const floor_id =
        getPlacementLabelId(entity_id, labels, 'floor', context.floors, warnOnce) ||
        context.areas?.[area_id]?.floor_id;
      const floor_name = context.floors?.[floor_id]?.name;

      const device_name = device?.name || '';
      const device_id = device?.id || '';
      const stateObj = context.states?.[originalEntity.entity_id];
      const legacyName =
        stateObj?.attributes?.friendly_name || originalEntity.name || originalEntity.entity_id;

      let name = legacyName;
      let entityName = originalEntity.name || originalEntity.original_name || entity_id;
      let nameConfig = null;

      if (formatEntityName) {
        const labelConfig = getNameLabelConfig(
          { entity_id: originalEntity.entity_id },
          entityLabels,
          deviceLabels,
          warnOnce,
        );
        if (stateObj) {
          if (labelConfig) {
            nameConfig = labelConfig;
            name = formatEntityName(stateObj, labelConfig);
          } else {
            name = formatEntityName(stateObj);
          }
          // The entity's own name part, independent of the `name_*` label override.
          entityName = formatEntityName(stateObj, { type: 'entity' }) || entityName;
        } else if (labelConfig) {
          // Without a state there is nothing to format: keep the legacy chain so the card still has a display name
          // and the label config stays on the entity for the builder.
          nameConfig = labelConfig;
        }
      } else if (
        [...entityLabels, ...deviceLabels].some((l) => {
          const parsed = parseNameLabel(l);
          return parsed !== null;
        })
      ) {
        warnOnce(
          '🍬 Bonbon Strategy: name labels (`name_*`) need a current Home Assistant with entity name formatting; ' +
            'ignoring them',
        );
      }

      const updatedEntity = {
        ...originalEntity,
        area_id: area_id,
        area: area_name,
        floor_id: floor_id,
        floor: floor_name,
        device: device_name,
        device_id: device_id,
        name: name,
        entity_name: entityName,
        labels: labels,
        nameConfig: nameConfig,
      };
      updatedEntity.hasLabel = function (label) {
        const accepted = [label, `bonbon_${label}`];
        if (updatedEntity.labels?.some((l) => accepted.includes(l))) return true;
        return false;
      };
      acc[entity_id] = updatedEntity;
      return acc;
    }, {});
  }
  context.entities = prepareEntities(context.entities);

  function getLabels(entities) {
    entities = entities || context.entities;
    return Object.values(entities).reduce((acc, e) => {
      (e.labels ?? []).forEach((label) => {
        (acc[label] ??= []).push(e);
      });
      return acc;
    }, {});
  }
  context.labels = getLabels();

  // `viewScope` is the key an order/hidden label is scoped to. Area views resolve cards twice (once scoped to the
  // area, once to the view), so it may be a list — later entries win, as before.
  function normalizeViewScopes(viewScope) {
    if (Array.isArray(viewScope)) {
      return viewScope.filter(Boolean);
    }
    return viewScope ? [viewScope] : [];
  }

  function getOrderNumber(c, sectionConfig = {}, viewScope = '') {
    const allLabels = [];
    if (c?.object) {
      Object.keys(c.object).forEach((key) => {
        if (key == 'order' || key == 'bonbon_order' || key.startsWith('order_') || key.startsWith('bonbon_order')) {
          allLabels.push(key + '_' + c.object[key]);
        }
      });
    }
    if (c?.entity?.labels) {
      allLabels.push(...c.entity.labels);
    }
    if (c?.entity?.device_id && context.devices?.[c?.entity.device_id]?.labels) {
      allLabels.push(...context.devices[c?.entity.device_id].labels);
    }

    const viewScopes = normalizeViewScopes(viewScope);
    const sectionScope = sectionConfig?.key || '';
    const scopes = ['']
      .concat(
        [
          ...viewScopes.map((scope) => scope + '_'),
          sectionScope ? sectionScope + '_' : '',
          ...viewScopes.map((scope) => (sectionScope ? scope + '_' + sectionScope + '_' : '')),
        ].filter(Boolean),
      )
      .map((scope) => {
        return ['order_' + scope, 'bonbon_order_' + scope];
      })
      .flat();

    let orderLabel = '';

    scopes.forEach((scope) => {
      allLabels.forEach((label) => {
        const suffix = label.slice(scope.length);
        if (label.startsWith(scope) && /^\d+(?:\.\d+)?$/.test(suffix)) {
          orderLabel = label;
        }
      });
    });

    if (orderLabel) {
      const match = orderLabel.match(/(\d+(?:\.\d+)?)$/);
      if (match) return parseFloat(match[1]);
    }
    return Infinity;
  }

  function sortByName(list) {
    return (list || []).sort((a, b) => {
      const nameA = a?.entity?.name || '';
      const nameB = b?.entity?.name || '';
      return nameA.localeCompare(nameB);
    });
  }

  function isHidden(c, sectionConfig = {}, viewScope = '') {
    const viewScopes = normalizeViewScopes(viewScope);
    const sectionScope = sectionConfig?.key || '';
    const scopes = ['']
      .concat(
        [
          ...viewScopes.map((scope) => '_' + scope),
          sectionScope ? '_' + sectionScope : '',
          ...viewScopes.map((scope) => (sectionScope ? '_' + scope + '_' + sectionScope : '')),
        ].filter(Boolean),
      )
      .map((scope) => {
        return ['hidden' + scope, 'bonbon_hidden' + scope];
      })
      .flat();
    return c?.entity?.hidden || scopes.some((scope) => c?.entity?.hasLabel(scope));
  }

  function sortEntities(list, sectionConfig = {}, viewScope = '') {
    const withOrder = [];
    const withoutOrder = [];

    (list || []).forEach((c) => {
      const order = getOrderNumber(c, sectionConfig, viewScope);
      if (order !== Infinity) {
        withOrder.push(c);
      } else {
        withoutOrder.push(c);
      }
    });
    withOrder.sort((a, b) => {
      const orderA = getOrderNumber(a, sectionConfig, viewScope);
      const orderB = getOrderNumber(b, sectionConfig, viewScope);
      return orderA - orderB;
    });
    const groups = {};
    withoutOrder.forEach((c) => {
      const devId = c.entity?.device_id || '__no_device__';
      if (!groups[devId]) groups[devId] = [];
      groups[devId].push(c);
    });

    Object.keys(groups).forEach((devId) => {
      groups[devId] = sortByName(groups[devId]);
    });
    const groupEntries = Object.keys(groups).map((devId) => ({
      devId,
      device: context.devices?.[devId] || null,
      objects: groups[devId],
    }));
    groupEntries.sort((a, b) => {
      const firstA = (a.objects && a.objects.length ? a.objects[0]?.entity?.name : '') || '';
      const firstB = (b.objects && b.objects.length ? b.objects[0]?.entity?.name : '') || '';
      return firstA.localeCompare(firstB);
    });
    const groupedObjects = groupEntries.flatMap((g) => g.objects);
    return [...withOrder, ...groupedObjects];
  }

  // The trailing argument of the runtime `:hide()` resolve calls may be a bound formatter or the current `hass`;
  // `hass.entities/...` are still read from the positional arguments as before.
  const refreshEntities = (entities, states, devices, floors, areas, hassOrFormatter) => {
    if (entities) {
      context.entities = {
        ...context.entities,
        ...prepareEntities(entities, states, devices, floors, areas, hassOrFormatter),
      };
    }
  };

  function resolveEntities(
    c,
    sectionConfig = {},
    viewScope = '',
    entities,
    states,
    devices,
    floors,
    areas,
    hassOrFormatter,
  ) {
    refreshEntities(entities, states, devices, floors, areas, hassOrFormatter);
    context.states = states || context.states;
    context.devices = devices || context.devices;
    context.floors = floors || context.floors;
    context.areas = areas || context.areas;
    return sortEntities(
      (Array.isArray(c) ? c : [c])
        .map(function (c) {
          if (c) {
            const elements = [];
            if (typeof c === 'string') {
              const selector = c;
              let hideSelectors = [];
              c = c.replace(/:hide\(([^)]*)\)/g, (_, hideSelector) => {
                const normalizedSelector = (hideSelector || '').trim();
                if (normalizedSelector) {
                  hideSelectors.push(normalizedSelector);
                }
                return '';
              });
              // let hide = hideSelectors.join('&&');

              let excludedEntity_ids = new Set();

              const notSelectors = [];
              c = c.replace(/:not\(([^)]*)\)/g, (_, notSelector) => {
                const normalizedSelector = (notSelector || '').trim();
                if (normalizedSelector) {
                  notSelectors.push(normalizedSelector);
                }
                return '';
              });

              if (notSelectors.length) {
                notSelectors.forEach((notSelector) => {
                  const excludedElements = resolveEntities(notSelector, sectionConfig, viewScope);
                  excludedElements.forEach((excluded) => {
                    const excludedEntityId = excluded.entity?.entity_id;
                    if (excludedEntityId) {
                      excludedEntity_ids.add(excludedEntityId);
                    }
                  });
                });
              }

              c = c.trim();

              const attrFilters = [];
              const attrFilterMatches = c.match(/\[([^\]]+)\]/g);
              if (attrFilterMatches) {
                c = c.replace(/\[([^\]]+)\]/g, '').trim();
                if (!c) c = '*';
                const hideAttrFilters = [];
                attrFilterMatches.forEach((match) => {
                  const inside = match.slice(1, -1).trim();
                  const m = inside.match(
                    /^([a-zA-Z0-9_-]+)\s*(>=|<=|>|<|\*=|\^=|\$=|=)\s*(?:"([^"]+)"|'([^']+)'|(\*)|(.*))$/,
                  );
                  if (m) {
                    const key = m[1];
                    const operator = m[2];
                    const valueStr = (m[3] || m[4] || m[5] || m[6] || '').trim();
                    if (operator === '=' && !valueStr) {
                      attrFilters.push({
                        key,
                        operator: 'exists-any',
                        values: [],
                      });
                    } else {
                      const values = valueStr.split('|').map((v) => v.trim());
                      attrFilters.push({ key, operator, values });
                    }
                    if (key === 'entity_category' || key === 'hidden') {
                      hideAttrFilters.push(match);
                    }
                  } else if (/^[a-zA-Z0-9_-]+$/.test(inside)) {
                    attrFilters.push({
                      key: inside,
                      operator: 'exists-truthy',
                      values: [],
                    });
                    if (inside === 'entity_category' || inside === 'hidden') {
                      hideAttrFilters.push(match);
                    }
                  }
                });
                if (hideSelectors.length && hideAttrFilters.length) {
                  hideSelectors = hideSelectors.map((hs) => hideAttrFilters.join('') + hs);
                }
              }
              const hide = hideSelectors.join('&&');

              const getAttributeValue = (entity, key) => {
                if (key == 'label') {
                  key = 'labels';
                }
                if (!entity) return undefined;
                const attrFromEntity = entity[key];
                if (attrFromEntity !== undefined) return attrFromEntity;
                const stateVal = context.states?.[entity.entity_id]?.[key];
                if (stateVal !== undefined) return stateVal;
                const stateAttr = context.states?.[entity.entity_id]?.attributes?.[key];
                if (stateAttr !== undefined) return stateAttr;
                return entity[key];
              };

              const hasAttribute = (entity, key) => {
                if (key == 'label') {
                  key = 'labels';
                }
                if (!entity) return false;
                if (Object.prototype.hasOwnProperty.call(entity, key)) return true;
                const stateVals = context.states?.[entity.entity_id];
                if (stateVals && Object.prototype.hasOwnProperty.call(stateVals, key)) return true;
                const stateAttrs = context.states?.[entity.entity_id]?.attributes;
                if (stateAttrs && Object.prototype.hasOwnProperty.call(stateAttrs, key)) return true;
                return false;
              };

              const matchValue = (actualValue, operator, allowedValues) => {
                const actualValues = Array.isArray(actualValue) ? actualValue : [actualValue];

                const matchesSingleValue = (singleValue, valueToMatch) => {
                  const a = String(singleValue).toLowerCase();
                  const val = String(valueToMatch).toLowerCase();

                  if (val === '*') return true;
                  if (operator === '=') return a === val;
                  if (operator === '*=') return a.includes(val);
                  if (operator === '^=') return a.startsWith(val);
                  if (operator === '$=') return a.endsWith(val);
                  if (operator === '>' || operator === '>=' || operator === '<' || operator === '<=') {
                    const isNumeric = (value) => value.trim() !== '' && Number.isFinite(Number(value));
                    const cmp = isNumeric(a) && isNumeric(val) ? Number(a) - Number(val) : a.localeCompare(val);
                    if (operator === '>') return cmp > 0;
                    if (operator === '>=') return cmp >= 0;
                    if (operator === '<') return cmp < 0;
                    if (operator === '<=') return cmp <= 0;
                  }
                  return false;
                };

                return actualValues.some((singleValue) =>
                  allowedValues.some((valueToMatch) => matchesSingleValue(singleValue, valueToMatch)),
                );
              };

              const isTruthy = (value) => {
                if (Array.isArray(value)) {
                  return value.length > 0;
                }
                return !!value;
              };

              const checkEntityCategory = (entity) => {
                const hasEntityCategoryFilter = attrFilters.some((f) => f.key === 'entity_category');
                if (!hasEntityCategoryFilter) {
                  return !entity.entity_category;
                }

                const entityCategory = entity.entity_category;

                return attrFilters
                  .filter((f) => f.key === 'entity_category')
                  .every((f) => {
                    const { values } = f;
                    if (values.some((v) => v === '*')) return true;
                    if (values.some((v) => v === 'sensor') && !entityCategory) {
                      return true;
                    }
                    return values.some((v) => v === entityCategory);
                  });
              };

              const checkHidden = (entity) => {
                const hasHiddenFilter = attrFilters.some((f) => f.key === 'hidden');
                if (!hasHiddenFilter) return !isHidden({ entity: entity }, sectionConfig, viewScope);

                return attrFilters
                  .filter((f) => f.key === 'hidden')
                  .every((f) => {
                    if (f.operator === 'exists-truthy') return isHidden({ entity: entity }, sectionConfig, viewScope);
                    if (f.operator === 'exists-any') return true;
                    return matchValue(
                      String(isHidden({ entity: entity }, sectionConfig, viewScope)),
                      f.operator,
                      f.values,
                    );
                  });
              };

              const getOtherFilters = () =>
                attrFilters.filter((f) => f.key !== 'entity_category' && f.key !== 'hidden');

              const checkOtherAttributes = (entity) => {
                const otherFilters = getOtherFilters();
                return (
                  otherFilters.length === 0 ||
                  otherFilters.every((f) => {
                    const { key, operator, values } = f;
                    if (operator === 'exists-truthy') {
                      const attr = getAttributeValue(entity, key);
                      return isTruthy(attr);
                    }
                    if (operator === 'exists-any') return hasAttribute(entity, key);
                    const attr = getAttributeValue(entity, key);
                    if (attr === undefined || attr === null) return false;
                    return matchValue(attr, operator, values);
                  })
                );
              };

              if (c.includes('*')) {
                const esc = (s) => s.replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&');
                const pattern = '^' + c.split('*').map(esc).join('.*') + '$';
                const re = new RegExp(pattern);
                Object.values(context.entities || {})
                  .filter((e) => re.test(e.entity_id))
                  .forEach((e) => {
                    if (
                      !excludedEntity_ids.has(e.entity_id) &&
                      checkEntityCategory(e) &&
                      checkHidden(e) &&
                      checkOtherAttributes(e)
                    ) {
                      elements.push({ selector: selector, hide: hide, entity: e });
                    }
                  });
              } else {
                if (context.entities?.[c]) {
                  const e = context.entities?.[c];
                  if (
                    !excludedEntity_ids.has(c) &&
                    checkEntityCategory(e) &&
                    checkHidden(e) &&
                    checkOtherAttributes(e)
                  ) {
                    elements.push({ selector: selector, hide: hide, entity: e });
                  }
                }
                if (context.devices?.[c]) {
                  Object.values(context.entities || {}).forEach((e) => {
                    if (
                      e.device_id === c &&
                      !excludedEntity_ids.has(e.entity_id) &&
                      checkEntityCategory(e) &&
                      checkHidden(e) &&
                      checkOtherAttributes(e)
                    ) {
                      elements.push({ selector: selector, hide: hide, entity: e });
                    }
                  });
                }
                if (context.labels?.[c]) {
                  context.labels[c].forEach((e) => {
                    if (
                      !excludedEntity_ids.has(e.entity_id) &&
                      checkEntityCategory(e) &&
                      checkHidden(e) &&
                      checkOtherAttributes(e)
                    ) {
                      elements.push({ selector: selector, hide: hide, entity: e });
                    }
                  });
                }
                if (context.labels?.['bonbon_' + c]) {
                  context.labels['bonbon_' + c].forEach((e) => {
                    if (
                      !excludedEntity_ids.has(e.entity_id) &&
                      checkEntityCategory(e) &&
                      checkHidden(e) &&
                      checkOtherAttributes(e)
                    ) {
                      elements.push({ selector: selector, hide: hide, entity: e });
                    }
                  });
                }
              }
            } else if (c.object && c.object.type) {
              elements.push({
                object: c.object,
              });
            } else if (!c?.selector && (c.entity_id || c.entity)) {
              elements.push({
                entity: context.entities[c.entity_id] || context.entities[c.entity],
                object: c,
              });
            } else if (c?.entity && c?.selector) {
              elements.push(c);
            } else {
              elements.push({ object: c });
            }
            return elements;
          }
        })
        .flat()
        .filter((c) => c),
      sectionConfig,
      viewScope,
    );
  }

  function resolveEntity(
    c,
    sectionConfig = {},
    viewScope = '',
    entities,
    states,
    devices,
    floors,
    areas,
    hassOrFormatter,
  ) {
    refreshEntities(entities, states, devices, floors, areas, hassOrFormatter);
    context.states = states || context.states;
    context.devices = devices || context.devices;
    context.floors = floors || context.floors;
    context.areas = areas || context.areas;
    return resolveEntities(c, sectionConfig, viewScope)[0];
  }

  function hasScopeFilter(selector, scopeKeys = ['floor_id', 'area_id']) {
    if (Array.isArray(selector)) {
      return selector.some(
        (entry) => typeof entry === 'string' && scopeKeys.some((scopeKey) => entry.includes(`[${scopeKey}=`)),
      );
    }

    if (typeof selector !== 'string') return false;
    return scopeKeys.some((scopeKey) => selector.includes(`[${scopeKey}=`));
  }

  function withDefaultScopeFilter(selector, scopeFilter, scopeKeys = ['floor_id', 'area_id']) {
    if (Array.isArray(selector)) {
      return selector.map((entry) => {
        if (typeof entry !== 'string') return entry;
        return hasScopeFilter(entry, scopeKeys) ? entry : entry + scopeFilter;
      });
    }

    if (typeof selector !== 'string' || !scopeFilter) return selector;
    return hasScopeFilter(selector, scopeKeys) ? selector : selector + scopeFilter;
  }

  function withAreaScope(selector, areaId, scopeKeys = ['floor_id', 'area_id']) {
    if (!areaId) return selector;
    return withDefaultScopeFilter(selector, `[area_id=${areaId}]`, scopeKeys);
  }

  function withFloorScope(selector, floorId, scopeKeys = ['floor_id', 'area_id']) {
    if (!floorId) return selector;
    return withDefaultScopeFilter(selector, `[floor_id=${floorId}]`, scopeKeys);
  }

  const cardMatchesAreaScope = (c, area, sectionConfig) => {
    if (c.object?.bonbon_area_id === '*' || c.object?.area_id === '*') return true;
    return (
      c.object?.bonbon_area_id == area.area_id ||
      c.object?.area_id == area.area_id ||
      (!c.object?.bonbon_area_id &&
        !c.object?.area_id &&
        (inArea(c, area) ||
          (sectionConfig.area_id &&
            (Array.isArray(sectionConfig.area_id)
              ? sectionConfig.area_id.some((areaId) => inArea(c, areaId))
              : inArea(c, sectionConfig.area_id)))))
    );
  };

  function inArea(c, area) {
    const areaId = area?.area_id || area;

    const entityAreaIds = Array.isArray(c.entity?.area_id)
      ? c.entity.area_id
      : c.entity?.area_id
        ? [c.entity.area_id]
        : [];
    if (entityAreaIds.includes(areaId)) return true;

    const objectBonbonAreaIds = Array.isArray(c.object?.bonbon_area_id)
      ? c.object.bonbon_area_id
      : c.object?.bonbon_area_id
        ? [c.object.bonbon_area_id]
        : [];
    if (objectBonbonAreaIds.includes(areaId)) return true;

    const objectAreaIds = Array.isArray(c.object?.area_id)
      ? c.object.area_id
      : c.object?.area_id
        ? [c.object.area_id]
        : [];
    if (objectAreaIds.includes(areaId)) return true;

    return false;
  }

  function onFloor(c, floor) {
    const floorId = floor?.floor_id || floor;

    const entityFloorIds = Array.isArray(c.entity?.floor_id)
      ? c.entity.floor_id
      : c.entity?.floor_id
        ? [c.entity.floor_id]
        : [];
    if (entityFloorIds.includes(floorId)) return true;

    const objectBonbonFloorIds = Array.isArray(c.object?.bonbon_floor_id)
      ? c.object.bonbon_floor_id
      : c.object?.bonbon_floor_id
        ? [c.object.bonbon_floor_id]
        : [];
    if (objectBonbonFloorIds.includes(floorId)) return true;

    const objectFloorIds = Array.isArray(c.object?.floor_id)
      ? c.object.floor_id
      : c.object?.floor_id
        ? [c.object.floor_id]
        : [];
    if (objectFloorIds.includes(floorId)) return true;

    return false;
  }

  return {
    getLabels,
    prepareEntities,
    sortByName,
    sortEntities,
    resolveEntities,
    resolveEntity,
    hasScopeFilter,
    withDefaultScopeFilter,
    withAreaScope,
    withFloorScope,
    cardMatchesAreaScope,
  };
}
