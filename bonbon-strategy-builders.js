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

export function createBuildersApi(panelUrl, config, states = {}, templateApi = null, hass = null) {
  // Home Assistant 2026.11+ composed names: the frontend exposes `hass.formatEntityName(stateObj, nameConfig)`.
  // Capability-detect it; without it the names prepared by the entity API (legacy friendly_name chain) are used.
  const formatter =
    hass && typeof hass.formatEntityName === 'function'
      ? (stateObj, nameConfig) => hass.formatEntityName(stateObj, nameConfig)
      : null;

  // Invalid `name_parts` values are reported once per dashboard generation (same message → same warning).
  const namePartWarnings = new Set();
  const warnNamePartsOnce = (message) => {
    if (!namePartWarnings.has(message)) {
      namePartWarnings.add(message);
      console.warn(message);
    }
  };

  // A card whose resolved type starts with `custom:` (Bubble Card, Mini Graph, other custom cards) only takes a
  // string `name`; built-in cards (weather-forecast, ...) accept a HA name config object/array and resolve it live.
  const isCustomCardType = (type) => typeof type === 'string' && type.startsWith('custom:');

  // A Home Assistant name config is one part object or an array of parts (`{ type: 'entity' }`, `{ type: 'text',
  // text: '...' }`, ...). Anything else (a string, undefined) is not a name config.
  const isNameConfig = (name) => {
    const parts = Array.isArray(name) ? name : [name];
    return parts.length > 0 && parts.every((part) => part && typeof part === 'object' && typeof part.type === 'string');
  };

  const formatName = (stateObj, nameConfig) =>
    formatter && stateObj ? formatter(stateObj, nameConfig) : undefined;

  const isTogglableEntity = (c) => {
    return (
      c.entity?.entity_id?.startsWith('light.') ||
      c.entity?.entity_id?.startsWith('switch.') ||
      c.entity?.entity_id?.startsWith('lock.') ||
      c.entity?.entity_id?.startsWith('valve.') ||
      c.entity?.entity_id?.startsWith('button.') ||
      c.entity?.entity_id?.startsWith('input_button.') ||
      c.entity?.entity_id?.startsWith('fan.') ||
      c.entity?.entity_id?.startsWith('humidifier.') ||
      c.entity?.entity_id?.startsWith('water_heater.') ||
      c.entity?.entity_id?.startsWith('input_boolean.') ||
      c.entity?.entity_id?.startsWith('automation.') ||
      c.entity?.entity_id?.startsWith('script.') ||
      c.entity?.entity_id?.startsWith('scene.')
    );
  };

  const hasBinaryState = (c) => {
    return (
      c.entity?.entity_id?.startsWith('light.') ||
      c.entity?.entity_id?.startsWith('switch.') ||
      c.entity?.entity_id?.startsWith('lock.') ||
      c.entity?.entity_id?.startsWith('valve.') ||
      c.entity?.entity_id?.startsWith('button.') ||
      c.entity?.entity_id?.startsWith('input_button.') ||
      c.entity?.entity_id?.startsWith('fan.') ||
      c.entity?.entity_id?.startsWith('humidifier.') ||
      c.entity?.entity_id?.startsWith('water_heater.') ||
      c.entity?.entity_id?.startsWith('input_boolean.') ||
      c.entity?.entity_id?.startsWith('automation.') ||
      c.entity?.entity_id?.startsWith('vacuum.') ||
      c.entity?.entity_id?.startsWith('lawn_mower.') ||
      c.entity?.entity_id?.startsWith('binary_sensor.') ||
      c.entity?.entity_id?.startsWith('person.') ||
      c.entity?.entity_id?.startsWith('device_tracker.') ||
      c.entity?.entity_id?.startsWith('sun.') ||
      c.entity?.entity_id?.startsWith('update.')
    );
  };

  // Card used when no template matches an entity, e.g. when the strategy is used without the template API.
  // Entity-less cards (area cards) keep the passive shape of the old hard-coded construction. The name is applied
  // centrally by `createButtonCard` (see `applyCardName`).
  const getFallbackCard = (c) => {
    const base = {
      type: 'custom:bubble-card',
      card_type: 'button',
      button_type: 'state',
      show_state: true,
      use_accent_color: true,
      button_action: { tap_action: { action: 'more-info' } },
    };
    if (c?.entity) {
      base.entity = c.entity.entity_id;
    } else {
      base.button_type = 'name';
      base.button_action = { tap_action: { action: 'none' } };
    }
    return base;
  };

  // Section `name_parts` option: resolved once per section config (the section config object is the same for every
  // card of a section), parsed with the shared `parseNameParts` tokenizer. An invalid value is warned once with the
  // offending value and treated as unset.
  const sectionNamePartsCache = new WeakMap();
  const getSectionNameConfig = (sectionConfig) => {
    if (!sectionConfig || typeof sectionConfig !== 'object') {
      return null;
    }
    if (sectionNamePartsCache.has(sectionConfig)) {
      return sectionNamePartsCache.get(sectionConfig);
    }
    const parsed = parseNameParts(sectionConfig.name_parts);
    if (parsed === false) {
      warnNamePartsOnce(
        `🍬 Bonbon Strategy: ignoring invalid name_parts "${sectionConfig.name_parts}" ` +
          '(use parent_device, device, area, floor, entity joined by underscores or as a list)',
      );
    }
    const nameConfig = parsed || null;
    sectionNamePartsCache.set(sectionConfig, nameConfig);
    return nameConfig;
  };

  // Renders a HA name config for a custom card / sub-button (string only): format it with the formatter when a state
  // object is present, else fall back to the entity's prepared display name.
  const resolveCustomName = (entity, nameConfig) => {
    const stateObj = states[entity.entity_id];
    return formatName(stateObj, nameConfig) ?? entity.name;
  };

  // Card name policy (shared by `createButtonCard` and `createSubButton`):
  // 1. `name` defined by the matched variant (or user config) wins; for custom cards a HA name config is converted
  //    to a string snapshot computed here, for built-in cards it is kept for HA to resolve live;
  // 2. with no `name`: the entity's `name_*` label config (`entity.nameConfig`) wins (built-in cards get the config
  //    live in HA, custom cards a formatted string);
  // 3. then the section's `name_parts` config (`getSectionNameConfig`);
  // 4. otherwise HA's default: built-in cards get no `name` (HA resolves its default), custom cards get `entity.name`.
  const applyCardName = (card, entity, context = {}) => {
    if (!card || !entity) {
      return card;
    }
    const isCustom = isCustomCardType(card.type);
    const stateObj = states[entity.entity_id];
    const labelConfig = entity.nameConfig || null;
    const sectionConfig =
      labelConfig || !context.sectionConfig ? null : getSectionNameConfig(context.sectionConfig);
    let name = card.name;

    if (name !== undefined && name !== null && name !== '') {
      if (isCustom && isNameConfig(name)) {
        const converted = formatName(stateObj, name);
        name = converted !== undefined ? converted : entity.name;
      }
    } else if (isCustom) {
      if (labelConfig) {
        name = resolveCustomName(entity, labelConfig);
      } else if (sectionConfig) {
        name = resolveCustomName(entity, sectionConfig);
      } else {
        name = entity.name;
      }
    } else if (labelConfig) {
      name = labelConfig;
    } else if (sectionConfig) {
      name = sectionConfig;
    } else {
      name = undefined;
    }

    if (name === undefined) {
      delete card.name;
    } else {
      card.name = name;
    }
    return card;
  };

  // A Bubble sub-button is a custom card: it takes a string name only. Order: a template `name` defined for the
  // entity's card (string wins, a HA name config is converted with the formatter), then the entity's `name_*` label
  // config, then the section's `name_parts` config, and otherwise the entity's display name.
  const getSubButtonName = (entity, options = {}) => {
    const sectionConfig = options.sectionConfig || {};
    const card = templateApi?.getCardTemplate?.({ entity }, {}, undefined);
    if (typeof card?.name === 'string') {
      return card.name;
    }
    if (isNameConfig(card?.name)) {
      return resolveCustomName(entity, card.name);
    }
    if (entity.nameConfig) {
      return resolveCustomName(entity, entity.nameConfig);
    }
    const nameConfig = getSectionNameConfig(sectionConfig);
    if (nameConfig) {
      return resolveCustomName(entity, nameConfig);
    }
    return entity.name;
  };

  // A Bubble Card's icon and its card body are separate action targets: the icon uses the card-level
  // `tap_action`/`hold_action`, the body uses `button_action`. Configuring only one of them therefore leaves the
  // icon with Bubble Card's own defaults. One rule for both, so they cannot drift: the icon taps like the button,
  // and a long press opens `more-info` (or the button's own hold action, where a card defines one).
  const applyIconActions = (card) => {
    if (card?.type !== 'custom:bubble-card') {
      return card;
    }
    const buttonActions = card.button_action || {};
    const entityId = typeof card.entity === 'string' ? card.entity : card.entity?.entity_id;
    if (!card.tap_action && buttonActions.tap_action) {
      card.tap_action = structuredClone(buttonActions.tap_action);
    }
    if (!card.hold_action) {
      if (buttonActions.hold_action) {
        card.hold_action = structuredClone(buttonActions.hold_action);
      } else if (entityId) {
        card.hold_action = { action: 'more-info' };
      }
    }
    return card;
  };

  // Deprecated: `actions` is only applied when the user configured it.
  const getConfiguredActions = (c) => {
    const configuredActions = config?.actions;
    if (!configuredActions || !c?.entity?.entity_id) {
      return null;
    }
    const domain = c.entity.entity_id.split('.')[0];
    const domainActions = configuredActions?.[domain];
    if (domainActions === false) {
      return null;
    }
    const domainConfig = typeof domainActions === 'object' && domainActions ? domainActions : null;
    const defaultConfig = typeof configuredActions?.['default'] === 'object' ? configuredActions['default'] : null;
    const actions = {};
    Object.keys(domainConfig || {}).forEach((key) => {
      actions[key] = domainConfig[key];
    });
    Object.keys(defaultConfig || {}).forEach((key) => {
      if (actions[key] === undefined) {
        actions[key] = defaultConfig[key];
      }
    });
    return Object.keys(actions).length ? actions : null;
  };

  const applyConfiguredActions = (card, c) => {
    // Applies to every generated Bubble Card (button, slider, cover, climate, media-player, select), not only
    // to `card_type: button` - that is what the option did before card templates existed.
    if (card?.type !== 'custom:bubble-card') {
      return card;
    }
    const actions = getConfiguredActions(c);
    if (!actions) {
      return card;
    }
    const isToggle = isTogglableEntity(c);
    const fallback = isToggle ? 'toggle' : 'more-info';
    const resolve = (value) => (value === 'auto' ? fallback : value);

    // Missing keys behave like the old shipped defaults (`icon: none`, `button: auto`), and an unset or
    // explicitly `none` icon falls back to the button action - that is what this option did before.
    const tapAction = resolve(actions.icon ?? 'none');
    const buttonAction = resolve(actions.button ?? 'auto');

    if (buttonAction) {
      card.button_action = {
        ...(card.button_action || {}),
        tap_action: { action: buttonAction },
      };
    }
    if (tapAction && tapAction !== 'none') {
      card.tap_action = { action: tapAction };
    } else {
      card.tap_action = { action: card.button_action?.tap_action?.action || card.tap_action?.action || 'none' };
    }
    return card;
  };

  const getHideStyles = (card, c, sectionConfig) => {
    const entityId = typeof card?.entity === 'string' ? card.entity : card?.entity?.entity_id;
    if (!entityId || !c?.hide) {
      return '';
    }
    // The last argument is the name formatter: `hass.formatEntityName` when the frontend exposes it (HA 2026.11+),
    // so the runtime entity resolution formats names exactly like the build-time pass. Older HA passes null.
    const formatterArg =
      'typeof hass.formatEntityName === "function" ? hass.formatEntityName.bind(hass) : null';
    return (
      '${hass.entities["' +
      entityId +
      '"] && this.parentElement ? "' +
      c?.hide +
      '".split("&&").map((s) => {return window.bonbon["' +
      panelUrl +
      '"].resolveEntity("' +
      entityId +
      '" + s, null, null, {"' +
      entityId +
      '": hass.entities["' +
      entityId +
      '"]}, hass.states, hass.devices, hass.floors, hass.areas, ' +
      formatterArg +
      ')}).filter(Boolean).length ? this.parentElement.style.display = "none" : this.parentElement.style.display = "block" : ""}' +
      (!sectionConfig?.show_if_empty
        ? '${Array.from(this?.parentElement?.parentElement?.querySelectorAll(":scope > :not([style*=\'display: none\'])")||[]).length || 0 > 0 ? (document.documentElement.style.setProperty("' +
          sectionConfig?.display_var +
          '", "block") + document.documentElement.style.setProperty("' +
          sectionConfig?.next_margin_var +
          '", "0")) : (document.documentElement.style.setProperty("' +
          sectionConfig?.display_var +
          '", "none") + document.documentElement.style.setProperty("' +
          sectionConfig?.next_margin_var +
          '", "calc(var(--bonbon-' +
          panelUrl +
          '-row-gap) * -1)"))}'
        : '')
    );
  };

  const createButtonCard = (c, sectionConfig = {}, options = {}, area = undefined) => {
    if (c?.object && !c?.bubble_card) {
      return c.object;
    }

    const card = templateApi?.getCardTemplate?.(c, sectionConfig, area);
    const base = card || getFallbackCard(c);

    // Central name policy: explicit variant `name` > entity/device `name_*` label > section `name_parts` > HA default.
    // Entity-less cards (area cards) are untouched (they get their `name` from `options` below).
    applyCardName(base, c?.entity, { sectionConfig });

    const hideStyles = getHideStyles(base, c, sectionConfig);
    if (hideStyles) {
      base.styles = base.styles ? hideStyles + '\n' + base.styles : hideStyles;
    }

    applyConfiguredActions(base, c);

    const merged = { ...base, ...(options || {}) };
    applyIconActions(merged);
    if (c?.object) {
      return {
        ...merged,
        ...c.object,
      };
    }
    return merged;
  };

  const createSeparatorCard = (sectionConfig, groups = [], styles = []) => {
    const name = sectionConfig.name || 'Custom Section';
    const icon = sectionConfig.icon || 'mdi:view-dashboard-edit';
    const card = {
      type: 'custom:bubble-card',
      card_type: 'separator',
      name: name,
      icon: icon,
      sub_button: { main: groups.map((g) => ({ group: g })) },
      bonbon_styles: styles,
    };
    return card;
  };

  const createSubButton = (c, options = {}, sectionConfig = {}) => {
    if (c?.object) {
      return c.object;
    }
    const base = {
      show_background: false,
      use_accent_color: true,
      show_state: false,
      content_layout: 'icon-left',
      fill_width: false,
      tap_action: { action: 'more-info' },
    };
    if (c?.entity) {
      const isToggle = isTogglableEntity(c);
      base.entity = c.entity.entity_id;
      base.show_state = !isToggle;
      base.show_background = isToggle && !options.show_attribute;
      // A sub-button has no `button_action`, so it takes the tap action the entity's card would get from
      // `card_variants` (toggle for lights/switches/locks, press for `button.*`) instead of Bubble's `more-info`
      // default, which made a switch sub-button open a dialog. `options.tap_action` (combine lights) still wins.
      const cardAction = templateApi?.getCardTemplate?.(c, {}, undefined)?.button_action?.tap_action;
      if (cardAction) {
        base.tap_action = cardAction;
      }
      // Same name policy as custom cards: a string name only (Bubble sub-buttons cannot take a HA name config).
      base.name = getSubButtonName(c.entity, { sectionConfig });
    }
    const merged = { ...base, ...(options || {}) };
    // An explicit `options.name` still wins; re-apply only when it left the name empty.
    if (!merged.name && c?.entity) {
      merged.name = getSubButtonName(c.entity, { sectionConfig });
    }
    return merged;
  };

  const resolveColumns = (sectionConfig, count) => {
    return (
      sectionConfig.columns ||
      Math.min(Math.max(sectionConfig.min_columns || 1, count || 0), sectionConfig.max_columns || 1)
    );
  };

  const createGrid = (cardsArray, sectionConfig) => {
    return {
      type: 'grid',
      columns: resolveColumns(sectionConfig, cardsArray?.length),
      square: false,
      cards: cardsArray,
    };
  };
  return {
    isTogglableEntity,
    hasBinaryState,
    createButtonCard,
    createSeparatorCard,
    createSubButton,
    createGrid,
    // The weather separator's `name: auto` uses the same resolution (label > section `name_parts` > entity name).
    getSubButtonName,
  };
}
