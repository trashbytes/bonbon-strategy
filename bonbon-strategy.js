// Release version. Single source of truth: logged in the console banner and read by the dev loader.
// Bump together with the CHANGELOG release heading and the git tag (see AGENTS.md, "Versioning & release log").
export const VERSION = '3.1.0-beta.11';

window.bonbon = window.bonbon || {};

// Cache-busting tag for the sibling modules. HACS supplies `hacstag` on the resource URL; a dashboard that
// registers the file itself carries HA's own `v` resource version instead (or nothing). Never let the tag fall
// through to `null`: HA serves `/local/` with a 31-day max-age, so a `?hacstag=null` URL pins the siblings to
// whatever the browser cached first and a new export arrives as `undefined` after an update.
const resourceParams = new URL(import.meta.url).searchParams;
const cacheTag = resourceParams.get('hacstag') || resourceParams.get('v') || VERSION;

const { defaultConfig, miniGraphCardTemplate } = await import(`./bonbon-strategy-config.js?hacstag=${cacheTag}`);
const {
  getWeatherIcon,
  mergeDeep,
  getAreaColors,
  getColorsFromColor,
  normalizeSectionColumn,
  applySectionColumns,
  upgradeConfig,
  resolveDefaultSelectors,
  findDeprecatedOptions,
  trackSliderValueContrast,
} = await import(`./bonbon-strategy-utils.js?hacstag=${cacheTag}`);
const { createTemplateApi, mergeCardVariants } = await import(`./bonbon-strategy-templates.js?hacstag=${cacheTag}`);

const { createStylesApi } = await import(`./bonbon-strategy-styles.js?hacstag=${cacheTag}`);
// The builders and entities modules import `bonbon-strategy-utils.js` themselves and need the same `hacstag` for it.
// A `#` fragment carries the tag across the import boundary without leaking into the module URL's query params.
const withTagMarker = (url) => `${url}#hacstag=${encodeURIComponent(cacheTag)}`;
const { createBuildersApi } = await import(withTagMarker(`./bonbon-strategy-builders.js?hacstag=${cacheTag}`));
const { createEntityApi } = await import(withTagMarker(`./bonbon-strategy-entities.js?hacstag=${cacheTag}`));

// Slider cards invert their value readout while the fill runs underneath it (see bubbleGlobal).
trackSliderValueContrast();

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// Turns the legacy section options `show_graphs` and `show_forecast` into
// section-scoped card variants, so the builders no longer branch on them.
// Section-scoped variants are matched after the global ones, so they always win.
const applySectionSugars = (config, userVariants = {}) => {
  const getForecastTemplates = (forecastType) => {
    const templates = {
      'weather.*[label=forecast_daily]': {
        type: 'weather-forecast',
        entity: 'entity.entity_id',
        show_current: true,
        show_forecast: true,
        forecast_type: 'daily',
      },
      'weather.*[label=forecast_hourly]': {
        type: 'weather-forecast',
        entity: 'entity.entity_id',
        show_current: true,
        show_forecast: true,
        forecast_type: 'hourly',
      },
      'weather.*[label=forecast]': {
        type: 'weather-forecast',
        entity: 'entity.entity_id',
        show_current: true,
        show_forecast: true,
      },
    };
    const genericTemplate = {
      type: 'weather-forecast',
      entity: 'entity.entity_id',
      show_current: true,
      show_forecast: true,
    };
    // `show_weather_card: true` used to render a forecast without choosing a type, let Home Assistant decide.
    // HA only accepts `daily | hourly | twice_daily` as `forecast_type`, so a boolean has to be normalised —
    // `true` means "daily" here, exactly what HA's own weather card editor falls back to.
    if (forecastType === true) {
      genericTemplate.forecast_type = 'daily';
    } else if (forecastType) {
      genericTemplate.forecast_type = forecastType;
    }
    templates['weather.*'] = genericTemplate;
    return templates;
  };

  Object.keys(config?.views || {}).forEach((viewKey) => {
    const sections = config.views[viewKey]?.sections || {};
    Object.keys(sections).forEach((sectionKey) => {
      const section = sections[sectionKey];
      if (!section) {
        return;
      }
      // The deprecated options become section-scoped variants in the global map. A variant the user already
      // wrote for the same section wins, so migrating is a no-op; a shipped default may be overridden by the option.
      const addTemplate = (selector, template) => {
        const key = `${selector}[section=${sectionKey}]`;
        if (isPlainObject(userVariants) && isPlainObject(userVariants[key])) {
          return;
        }
        config.card_variants[key] = template;
      };
      if (section.show_graphs) {
        // Entities resolved through `area.<attribute>` carry no labels, so the generic selectors come last.
        addTemplate('sensor.*', { ...miniGraphCardTemplate });
        addTemplate('binary_sensor.*', { ...miniGraphCardTemplate });
      }
      if (section.show_forecast) {
        const forecastTemplates = getForecastTemplates(section.show_forecast);
        Object.keys(forecastTemplates).forEach((selector) => addTemplate(selector, forecastTemplates[selector]));
      }
    });
  });
  return config;
};

// One notice card naming every deprecated option still in the user config and what replaces it. It is prepended
// to the first view, so a dashboard that relies on one of them says so where the user sees it, and disappears as
// soon as the config is migrated. A long list is cut off here; the console warning carries all of it.
// The notice is dismissable: the dismissal is stored per dashboard and keyed on the running VERSION, so it stays
// hidden for that release and returns with the next update instead of on every reload.
const DISMISS_STORAGE_PREFIX = 'bonbon-deprecation-dismissed:';

export const readDismissedVersion = (panelUrl) => {
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_PREFIX + panelUrl);
  } catch {
    return null;
  }
};

const writeDismissedVersion = (panelUrl, version) => {
  try {
    window.localStorage.setItem(DISMISS_STORAGE_PREFIX + panelUrl, version);
  } catch {
    // Storage disabled (private mode, hardened browser): the notice simply stays visible.
  }
};

const createDeprecationCard = (notices, panelUrl) => {
  return {
    type: 'custom:bonbon-deprecation-notice',
    notices,
    panel: panelUrl,
    version: VERSION,
    dismiss_label: 'Hide until the next update',
  };
};

// The notice text is built from config keys, i.e. from user YAML, and rendered through innerHTML. Escaping keeps a
// crafted key name from injecting markup.
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// The fix texts mark identifiers with backticks. Escape first, then turn the pairs into real <code> elements, so
// the card renders them as code instead of printing the backticks. An unbalanced backtick is left as it is.
const formatNoticeText = (value) =>
  escapeHtml(value).replace(/`([^`]+)`/g, '<code>$1</code>');

// The cards live inside shadow roots (`hui-card` holds the card element in its own shadow DOM), so `closest()`
// stops at the host boundary. This walks up through hosts until it finds the tag.
const closestAcrossRoots = (element, tag) => {
  let node = element;
  while (node) {
    const hit = node.closest ? node.closest(tag) : null;
    if (hit) {
      return hit;
    }
    const root = node.getRootNode ? node.getRootNode() : null;
    node = root && root.host ? root.host : null;
  }
  return null;
};

// Renders the notice the strategy generates and owns the dismiss button. A dedicated element is needed because
// the button has to write to localStorage and take the card out of the view; a Markdown card cannot do either.
class BonbonDeprecationNotice extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  getCardSize() {
    return 3;
  }

  connectedCallback() {
    this._render();
  }

  _render() {
    const config = this._config;
    if (!config || this._rendered) {
      return;
    }
    this._rendered = true;

    const notices = config.notices || [];
    const shown = notices.slice(0, 6);
    const more = notices.length - shown.length;

    const rows = shown
      .map(
        (notice) =>
          `<div class="row"><code class="path">${escapeHtml(notice.path)}</code><span class="fix">${formatNoticeText(
            notice.fix,
          )}</span></div>`,
      )
      .join('');
    const moreRow = more > 0 ? `<div class="row muted">…and ${more} more, see the browser console</div>` : '';

    const shadow = this.attachShadow({ mode: 'open' });
    // The notice is a plain card, so it would otherwise keep Home Assistant's own card shadow instead of the
    // strategy's: a flat body plus the overlay shadow the generated cards paint as `::after`. Both come from the
    // per-dashboard variables the strategy sets on `documentElement`, so the notice follows light/dark mode and a
    // user's own `styles` overrides. The fallbacks mirror `getVariables()` for the case where the notice renders
    // before the variables are written.
    const panel = config.panel;
    const varName = (suffix) => `--bonbon-${panel}-${suffix}`;
    shadow.innerHTML = `
      <style>
        ha-card {
          position: relative;
          padding: 12px 14px 10px;
          box-sizing: border-box;
          font-size: 13px;
          line-height: 1.45;
          background: var(${varName('card-background')}, var(--card-background-color));
          border: none;
          border-radius: var(${varName('border-radius')}, 12px);
          box-shadow: none;
          overflow: visible;
        }
        ha-card::after {
          content: '';
          position: absolute;
          inset: 0;
          display: block;
          pointer-events: none;
          border-radius: var(${varName('border-radius')}, 12px);
          box-shadow: var(
            ${varName('box-shadow')},
            0 2px 6px rgba(0, 0, 0, 0.05),
            inset 0 0.5px 0 0 rgba(255, 255, 255, 0.2),
            inset 0 -0.5px 0 0 rgba(0, 0, 0, 0.1)
          );
        }
        .head {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 500;
        }
        .head ha-icon {
          color: var(--warning-color, #ff9800);
          --mdc-icon-size: 20px;
        }
        .title {
          flex: 1;
        }
        .close {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: none;
          color: var(--secondary-text-color, #727272);
          cursor: pointer;
        }
        .close:hover {
          background: rgba(0, 0, 0, 0.06);
        }
        .close ha-icon {
          --mdc-icon-size: 18px;
        }
        .rows {
          margin: 8px 0 0 28px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .row {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        code {
          font-family: var(--code-font-family, monospace);
          font-size: 12px;
          padding: 1px 4px;
          border-radius: 4px;
          background: rgba(127, 127, 127, 0.14);
          color: var(--primary-text-color);
        }
        code.path {
          font-size: 11px;
          align-self: flex-start;
          background: none;
          padding: 0;
          color: var(--secondary-text-color, #727272);
          word-break: break-all;
        }
        .fix {
          color: var(--primary-text-color);
        }
        .muted {
          color: var(--secondary-text-color, #727272);
        }
        .foot {
          margin: 10px 0 0 28px;
          color: var(--secondary-text-color, #727272);
        }
      </style>
      <ha-card>
        <div class="head">
          <ha-icon icon="mdi:alert-outline"></ha-icon>
          <span class="title">Deprecated configuration</span>
          <button class="close" title="${config.dismiss_label || 'Dismiss'}" aria-label="${
            config.dismiss_label || 'Dismiss'
          }"><ha-icon icon="mdi:close"></ha-icon></button>
        </div>
        <div class="rows">${rows}${moreRow}</div>
        <div class="foot">These options still work in this version and will be removed in v4.0.0.</div>
      </ha-card>
    `;

    shadow.querySelector('.close').addEventListener('click', () => {
      writeDismissedVersion(config.panel, config.version);
      // Take the card out of the view without waiting for a reload; the strategy skips it from then on. The
      // notice sits in a section of its own, so the grid wrapper and the empty section go with it — otherwise
      // the section keeps its row gap as a blank strip above the dashboard.
      const section = closestAcrossRoots(this, 'hui-section');
      const gridSection = closestAcrossRoots(this, 'hui-grid-section');
      const host = closestAcrossRoots(this, 'hui-card') || gridSection || this;
      host.style.display = 'none';
      if (section && !Array.from(section.querySelectorAll('hui-card')).some((card) => card.style.display !== 'none')) {
        section.style.display = 'none';
      }
    });
  }
}

if (!customElements.get('bonbon-deprecation-notice')) {
  customElements.define('bonbon-deprecation-notice', BonbonDeprecationNotice);
}

export class BonbonStrategy {
  static async generate(userConfig, hass) {
    const panelUrl = hass.panelUrl;
    const globals = {};
    window.bonbon[panelUrl] = globals;

    const {
      prepareEntities,
      resolveEntity,
      resolveEntities,
      hasScopeFilter,
      withAreaScope,
      withFloorScope,
      cardMatchesAreaScope,
    } = createEntityApi({
      entities: hass.entities,
      devices: hass.devices,
      states: hass.states,
      floors: hass.floors,
      areas: hass.areas,
      hass: hass,
    });

    const entities = prepareEntities(hass.entities, hass.states, hass.devices, hass.floors, hass.areas);

    globals.resolveEntities = resolveEntities;
    globals.resolveEntity = resolveEntity;

    try {
      const views = [];
      let homeView = null;
      // Detection runs on the raw user config: the merged config already contains the keys `upgradeConfig`
      // derived from the legacy ones, and the shipped defaults have none of them.
      const deprecatedOptions = findDeprecatedOptions(userConfig);
      // Card variants are merged by selector key instead of deep-merging the selector strings, otherwise a
      // user override of `light.*` would also override the dimmable `light.*[...]` default. Precedence is
      // shipped defaults < deprecated section options < user variants.
      const { card_variants: userCardVariants, ...userConfigRest } = userConfig || {};
      const config = upgradeConfig(resolveDefaultSelectors(mergeDeep(defaultConfig, userConfigRest), defaultConfig));
      applySectionSugars(config, userCardVariants);
      config.card_variants = mergeCardVariants(config.card_variants, userCardVariants);

      const dashboardName =
        Object.values(hass?.panels).find((p) => p?.url_path === panelUrl)?.title ||
        hass?.config?.location_name ||
        'Home';

      // A non-object `styles` block (empty YAML node, typo) must not take the whole dashboard down.
      if (!isPlainObject(config.styles)) {
        config.styles = { ...defaultConfig.styles };
      }

      const accentColor = config.styles.primary_accent_color;
      // Only a well-formed hex value goes through the colour math; anything else (a named colour, a variable) is
      // passed through untouched instead of turning into `hsl(NaN, NaN%, NaN%)`.
      const isHexAccentColor = typeof accentColor === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(accentColor);

      config.styles.primary_accent_color_light = isHexAccentColor
        ? getColorsFromColor(accentColor, false).activeColor
        : accentColor;

      config.styles.primary_accent_color_dark = isHexAccentColor
        ? getColorsFromColor(accentColor, true).activeColor
        : accentColor;

      const { css, observeDarkMode, cssValue, getStyles, getVariables } = createStylesApi(panelUrl, config);
      // Template matching resolves selectors against the full registry once per selector and then matches by
      // `entity_id`, so one card's template does not depend on the registry being filtered down to it.
      const templateApi = createTemplateApi(
        { card_variants: config.card_variants, card_defaults: config.card_defaults },
        hass.states,
        (selector, sectionConfig) =>
          createEntityApi({
            entities: hass.entities,
            devices: hass.devices,
            states: hass.states,
            floors: hass.floors,
            areas: hass.areas,
            hass: hass,
          }).resolveEntities(selector, sectionConfig || {}, ''),
      );
      const {
        createButtonCard,
        createSeparatorCard,
        createGrid,
        createSubButton,
        getSubButtonName,
        isTogglableEntity,
        hasBinaryState,
      } = createBuildersApi(panelUrl, config, hass.states, templateApi, hass);

      const styles = getStyles();
      const cssVars = getVariables();

      Object.values(hass.areas || {})
        .filter((a) => !a.labels?.includes('hidden') && !a.labels?.includes('bonbon_hidden'))
        .map(function (area, index, areas) {
          const lightAreaColors = getAreaColors(area, index, areas, false, config.styles);
          cssVars.light['--area-' + area.area_id + '-light-color'] = lightAreaColors.lightColor;
          cssVars.light['--area-' + area.area_id + '-medium-color'] = lightAreaColors.mediumColor;
          cssVars.light['--area-' + area.area_id + '-shade-color'] = lightAreaColors.shadeColor;

          const darkAreaColors = getAreaColors(area, index, areas, true, config.styles);
          cssVars.dark['--area-' + area.area_id + '-light-color'] = darkAreaColors.lightColor;
          cssVars.dark['--area-' + area.area_id + '-medium-color'] = darkAreaColors.mediumColor;
          cssVars.dark['--area-' + area.area_id + '-shade-color'] = darkAreaColors.shadeColor;
        });

      observeDarkMode((isDarkMode) => {
        const rootElement = document.documentElement;
        if (!rootElement) {
          return;
        }

        const globalVars = cssVars.global;
        const activeVars = isDarkMode ? cssVars.dark : cssVars.light;
        const inactiveVars = isDarkMode ? cssVars.light : cssVars.dark;

        Object.keys(inactiveVars || {}).forEach((variableName) => {
          rootElement.style.removeProperty(variableName);
        });

        Object.entries({ ...globalVars, ...activeVars }).forEach(([variableName, variableValue]) => {
          if (variableValue === undefined || variableValue === null || variableValue === '') {
            rootElement.style.removeProperty(variableName);
            return;
          }

          rootElement.style.setProperty(variableName, String(variableValue));
        });
      });

      const expandedViews = { ...config.views };
      // A built-in view switched off with `bonbon_home: false` / `bonbon_area: false` (or left as an empty YAML
      // node) arrives as a non-object. Reading `.disabled`/`.sections` off it threw and took the whole dashboard
      // down, so both built-ins are normalised to a view object up front.
      const asView = (view) => (isPlainObject(view) ? view : { disabled: true });
      const homeViewConfig = asView(expandedViews.bonbon_home);
      const areaViewSectionSource = asView(expandedViews.bonbon_area);
      expandedViews.bonbon_home = homeViewConfig;
      expandedViews.bonbon_area = areaViewSectionSource;

      const homeSections = isPlainObject(homeViewConfig.sections) ? homeViewConfig.sections : {};
      const areaSectionConfig = { ...(isPlainObject(homeSections.bonbon_areas) ? homeSections.bonbon_areas : {}) };
      // Area cards navigate into the area views, so without them they must not link anywhere.
      const areaViewsEnabled = !areaViewSectionSource.disabled;

      const _floors = Object.values({
        ...(hass.floors || {}),
        _areas: {
          name: areaSectionConfig.name,
          floor_id: '_areas',
          icon: areaSectionConfig.icon || 'mdi:sofa',
          level: Number.MAX_SAFE_INTEGER,
        },
      });

      const _areas = Object.values(hass.areas || {})
        .filter((a) => !a.labels?.includes('hidden') && !a.labels?.includes('bonbon_hidden'))
        .map(function (area, index, areas) {
          area.categorizedEntityIds = [];
          return area;
        });
      const _floorIds = new Set(Object.keys(hass.floors || {}));

      if (!homeViewConfig.disabled) {
        // `sections` is guaranteed to exist (see `homeSections` above), but a user view without one was normalised
        // to an empty map there, so a delete on a view without the area section must not assume anything.
        if (!isPlainObject(homeViewConfig.sections)) {
          homeViewConfig.sections = {};
        }
        delete homeViewConfig.sections.bonbon_areas;

        _floors.forEach((floor, index, floors) => {
          const viewKey = 'bonbon_home';
          const floorAreas = _areas.filter(
            (area) => (_floorIds.has(area.floor_id) ? area.floor_id : '_areas') == floor.floor_id,
          );
          const sectionConfig = { ...areaSectionConfig };
          sectionConfig.name = floor.name;
          // A floor without a `level` deliberately keeps `mdi:home-floor-undefined`: the bogus icon name makes the
          // missing level visible (Home Assistant renders nothing for a name that does not exist), while a
          // plausible-looking fallback like `home-floor-0` would silently pretend the floor is the ground floor.
          // Do not replace this with a "sane" default — see AGENTS.md, "Intentional decisions".
          sectionConfig.icon = floor.icon || 'mdi:home-floor-' + String(floor.level).replace('-', 'negative-');
          sectionConfig.cards = [];
          sectionConfig.separator_buttons = withFloorScope(sectionConfig.separator_buttons, floor.floor_id);

          floorAreas.forEach((area) => {
            const subButtonEntities = resolveEntities(
              withAreaScope(
                (Array.isArray(sectionConfig.sub_buttons) ? sectionConfig.sub_buttons : [sectionConfig.sub_buttons])
                  .map((c) => {
                    return typeof c === 'string' ? (c.startsWith('area.') ? area[c?.split('.')[1]] || '' : c) : c;
                  })
                  .filter(Boolean),
                area.area_id,
              ),
              sectionConfig,
              viewKey,
            );

            // Same split as the separator: `sub_combine_lights` pools only the resolved `light.*` entities, emits the
            // combined light pairs as the first sub-button group (`g_main_0`) and keeps every other entity — another
            // domain, or an explicit YAML card object without `.entity` — as a normal sub-button. Without lights the
            // list stays flat as before (Bubble's auto group).
            const subCombineLights = !!sectionConfig.sub_combine_lights;
            const subButtonLights = subCombineLights
              ? subButtonEntities.filter((c) => c?.entity?.entity_id?.startsWith('light.'))
              : [];
            const subButtonOtherEntities = subCombineLights
              ? subButtonEntities.filter((c) => !c?.entity?.entity_id?.startsWith('light.'))
              : subButtonEntities;

            const lightSubButtons = subButtonLights
              .map((c) =>
                ['off', 'on'].map((state) =>
                  createSubButton(
                    c,
                    {
                      icon: sectionConfig.sub_combine_lights == 'always' ? 'mdi:lightbulb-group' : '',
                      tap_action: {
                        action: 'call-service',
                        service: 'light.turn_' + state,
                        target: {
                          entity_id: subButtonLights.map((light) => light.entity.entity_id),
                        },
                      },
                    },
                    sectionConfig,
                  ),
                ),
              )
              .flat();

            const otherSubButtons = subButtonOtherEntities
              .map((c) => createSubButton(c, {}, sectionConfig))
              .filter(Boolean);

            const subButtons = lightSubButtons.length
              ? [lightSubButtons, otherSubButtons].filter((group) => group.length).map((group) => ({ group }))
              : otherSubButtons;

            const inlineButtons = resolveEntities(
              withAreaScope(
                (Array.isArray(sectionConfig.inline_buttons)
                  ? sectionConfig.inline_buttons
                  : [sectionConfig.inline_buttons]
                )
                  .map((c) => {
                    return typeof c === 'string' ? (c.startsWith('area.') ? area[c?.split('.')[1]] || '' : c) : c;
                  })
                  .filter(Boolean),
                area.area_id,
              ),
              sectionConfig,
              viewKey,
            )
              .map((c) => {
                if (c?.entity) {
                  return createSubButton(
                    { entity: c.entity },
                    {
                      fill_width: false,
                    },
                    sectionConfig,
                  );
                }
              })
              .filter(Boolean);

            const hasInlineButtons = Array.isArray(sectionConfig.inline_buttons)
              ? sectionConfig.inline_buttons.length > 0
              : !!sectionConfig.inline_buttons;

            const areaCard = createButtonCard(null, sectionConfig, {
              icon: area.icon,
              show_state: false,
              name: area.name.split(' (')[0],
              button_action: areaViewsEnabled
                ? {
                    tap_action: { action: 'navigate', navigation_path: `bonbon_area_${area.area_id}` },
                    hold_action: { action: 'navigate', navigation_path: `/config/areas/area/${area.area_id}` },
                  }
                : { tap_action: { action: 'none' } },
              sub_button: {
                main: subButtons,
                bottom: [
                  {
                    buttons_layout: 'inline',
                    justify_content: 'start',
                    group: inlineButtons,
                  },
                ],
                bottom_layout: 'inline',
              },
              rows: hasInlineButtons ? 1.4 : 1,
              styles: css`
                :host {
                  --area-light-color: var(--area-${area.area_id}-light-color);
                  --area-medium-color: var(--area-${area.area_id}-medium-color);
                  --area-shade-color: var(--area-${area.area_id}-shade-color);
                }
                .bubble-main-icon-container {
                  pointer-events: none;
                }
              `,
              bonbon_styles: [
                'bubbleAreaBase',
                lightSubButtons.length
                  ? sectionConfig.sub_combine_lights === 'always'
                    ? 'bubbleAreaSubButtonAlways'
                    : 'bubbleAreaSubButtonDefault'
                  : '',
              ],
            });
            sectionConfig.cards.push(areaCard);
          });
          expandedViews.bonbon_home.sections['bonbon_floor_' + floor.floor_id] = sectionConfig;
        });
      } else {
        delete expandedViews.bonbon_home;
      }

      // Area objects are kept out of the emitted view config; they only feed `area.*` placeholders
      // in card templates and are looked up by view key.
      const areaViewAreas = {};

      if (!areaViewSectionSource.disabled) {
        const areaViewConfig = { ...areaViewSectionSource };

        _areas.forEach((area) => {
          const viewKey = 'bonbon_area_' + area.area_id;
          const viewConfig = {
            title: area.name,
            icon: area.icon,
            subview: !!areaViewConfig.subview,
            path: viewKey,
            max_columns: areaViewConfig.max_columns || 1,
            sections: {},
          };
          areaViewAreas[viewKey] = area;
          Object.keys(areaViewConfig.sections || {})
            .filter((key) => {
              const section = areaViewConfig.sections[key];
              // Same guard as the view transform below: a section that is not a mapping is skipped instead of
              // throwing on `.disabled`, and `null` is the "not configured" value an empty YAML node leaves.
              if (!isPlainObject(section)) {
                if (section !== null && section !== undefined) {
                  console.warn(
                    `🍬 Bonbon Strategy: section "bonbon_area.${key}" is not a mapping (got ${JSON.stringify(
                      section,
                    )}), so it is skipped.`,
                  );
                }
                return false;
              }
              return !section.disabled;
            })
            .sort((aKey, bKey) => {
              const orderA = areaViewConfig.sections[aKey].order ?? Number.MAX_SAFE_INTEGER;
              const orderB = areaViewConfig.sections[bKey].order ?? Number.MAX_SAFE_INTEGER;
              return orderA - orderB;
            })
            .forEach((key) => {
              const sectionConfig = { ...areaViewConfig.sections[key] };
              sectionConfig.key = key;
              sectionConfig.view = viewKey;
              // Cards are resolved a second time in the view transform below, where `viewScope` is the view key.
              // Keeping the area id here lets `order_<area_id>_<n>` labels survive that pass.
              sectionConfig.order_scopes = [area.area_id, viewKey];
              if (
                !sectionConfig.area_id ||
                (Array.isArray(sectionConfig.area_id)
                  ? sectionConfig.area_id.includes(area.area_id)
                  : sectionConfig.area_id == area.area_id)
              ) {
                const areaCards = (Array.isArray(sectionConfig.cards) ? sectionConfig.cards : [sectionConfig.cards])
                  .map((c) => {
                    return typeof c === 'string' ? (c.startsWith('area.') ? area[c?.split('.')[1]] || '' : c) : c;
                  })
                  .filter(Boolean);
                if (areaCards && areaCards.length) {
                  sectionConfig.cards = resolveEntities(
                    withAreaScope(areaCards, area.area_id),
                    sectionConfig,
                    area.area_id,
                  ).filter(
                    (c) =>
                      (hasScopeFilter(c.selector, ['area_id']) || cardMatchesAreaScope(c, area, sectionConfig)) &&
                      ((key != 'bonbon_miscellaneous' && area.categorizedEntityIds.push(c?.entity?.entity_id)) ||
                        !area.categorizedEntityIds.includes(c?.entity?.entity_id)),
                  );

                  sectionConfig.separator_buttons = resolveEntities(
                    withAreaScope(sectionConfig.separator_buttons, area.area_id),
                    sectionConfig,
                    area.area_id,
                  );
                }
                viewConfig.sections[key] = sectionConfig;
              }
            });
          expandedViews[viewKey] = viewConfig;
        });
      }
      delete expandedViews.bonbon_area;

      const transformedViews = { ...expandedViews };

      Object.keys(transformedViews || {}).forEach((viewKey) => {
        const viewConfig = { ...(transformedViews[viewKey] || {}) };
        if (!viewConfig.disabled) {
          viewConfig.max_columns = viewConfig.max_columns || 1;

          // A view without a `sections` map — a bare custom view, or `cards:` written at view level the way a
          // plain HA dashboard does it — used to throw inside `Object.keys()` and take the whole dashboard down
          // with it (all views are lost, only the Error card remains). Treat it as an empty view and name the
          // mistake in the console instead.
          if (!isPlainObject(viewConfig.sections)) {
            if (viewConfig.cards) {
              console.warn(
                `🍬 Bonbon Strategy: view "${viewKey}" has \`cards\` but no \`sections\` — cards have to live in a section, so they are not rendered.`,
              );
            }
            viewConfig.sections = {};
          }

          const sections = Object.keys(viewConfig.sections)
            .filter((key) => {
              const section = viewConfig.sections[key];
              // A section written as `false`, `0` or a string is not a section. Skipping it keeps the other
              // views alive; `null` means "not configured" and is skipped silently, like `mergeDeep` does.
              if (!isPlainObject(section)) {
                if (section !== null && section !== undefined) {
                  console.warn(
                    `🍬 Bonbon Strategy: section "${viewKey}.${key}" is not a mapping (got ${JSON.stringify(
                      section,
                    )}), so it is skipped.`,
                  );
                }
                return false;
              }
              return !section.disabled;
            })
            .sort((aKey, bKey) => {
              const orderA = viewConfig.sections[aKey].order ?? Number.MAX_SAFE_INTEGER;
              const orderB = viewConfig.sections[bKey].order ?? Number.MAX_SAFE_INTEGER;
              return orderA - orderB;
            })
            .map((key, i, arr) => {
              const sectionConfig = viewConfig.sections[key];
              const nextKey = arr[i + 1] || '';
              sectionConfig.key = key;
              sectionConfig.view = viewKey;
              sectionConfig.display_var = '--' + panelUrl + '_' + viewKey + '_' + key + '_display';
              sectionConfig.margin_var = '--' + panelUrl + '_' + viewKey + '_' + key + '_margin';
              sectionConfig.next_margin_var = '--' + panelUrl + '_' + viewKey + '_' + nextKey + '_margin';
              const section = {
                cards: [],
                bonbon_column: normalizeSectionColumn(sectionConfig.column),
                card_mod: {
                  style: css`
                    :host {
                      display: var(${sectionConfig.display_var}, block) !important;
                      ${
                        viewConfig.max_columns == 1 ? `margin-top: var(${sectionConfig.margin_var}, 0) !important;` : ''
                      }
                    }
                  `,
                },
              };
              const cards = resolveEntities(
                sectionConfig.cards,
                sectionConfig,
                sectionConfig.order_scopes || viewKey,
              ).map(function (c) {
                return createButtonCard(c, sectionConfig, {}, areaViewAreas[viewKey]);
              });

              if (!sectionConfig.hide_separator && (cards.length || sectionConfig.show_if_empty)) {
                const separatorSubEntities = resolveEntities(
                  sectionConfig.separator_buttons,
                  sectionConfig,
                  sectionConfig.order_scopes || viewKey,
                );

                // `separator_combine_lights` pools only the resolved `light.*` entities of `separator_buttons`; every
                // other entry — another domain, or an explicit YAML card object without `.entity` — stays a normal
                // sub-button. The combined light pairs are emitted as the first sub-button group (`g_main_0`) and the
                // rest as a second (`g_main_1`), because the combine rules hide and recolour a whole group and must
                // not touch the other buttons.
                const combineLights = !!sectionConfig.separator_combine_lights;
                const separatorLights = combineLights
                  ? separatorSubEntities.filter((c) => c?.entity?.entity_id?.startsWith('light.'))
                  : [];
                const separatorOtherEntities = combineLights
                  ? separatorSubEntities.filter((c) => !c?.entity?.entity_id?.startsWith('light.'))
                  : separatorSubEntities;

                const separatorLightButtons = separatorLights
                  .map((c) =>
                    ['off', 'on'].map((state) =>
                      createSubButton(
                        c,
                        {
                          icon: sectionConfig.separator_combine_lights == 'always' ? 'mdi:lightbulb-group' : '',
                          tap_action: {
                            action: 'call-service',
                            service: 'light.turn_' + state,
                            target: {
                              entity_id: separatorLights.map((light) => light.entity.entity_id),
                            },
                          },
                        },
                        sectionConfig,
                      ),
                    ),
                  )
                  .flat();

                const separatorOtherButtons = separatorOtherEntities
                  .map((c) =>
                    createSubButton(
                      c,
                      key == 'bonbon_weather'
                        ? {
                            icon: 'mdi:thermometer',
                            show_attribute: true,
                            attribute: 'temperature',
                            show_state: false,
                          }
                        : {},
                      sectionConfig,
                    ),
                  )
                  .filter(Boolean);

                const separatorGroups = [separatorLightButtons, separatorOtherButtons].filter((group) => group.length);

                const separatorStyles = separatorLightButtons.length
                  ? sectionConfig.separator_combine_lights == 'always'
                    ? ['bubbleSeparatorLightsSubButtonAlways']
                    : ['bubbleSeparatorLightsSubButtonDefault']
                  : [];
                if (key == 'bonbon_weather') {
                  if (sectionConfig.icon == 'auto') {
                    sectionConfig.icon = getWeatherIcon(
                      hass.states[separatorSubEntities?.[0]?.entity?.entity_id]?.state,
                    );
                  }
                  if (sectionConfig.name == 'auto') {
                    const separatorEntity = separatorSubEntities?.[0]?.entity;
                    // Same resolution as cards and sub-buttons: `name_*` label > section `name_parts` > entity name.
                    sectionConfig.name = separatorEntity
                      ? getSubButtonName(separatorEntity, { sectionConfig }) || 'Weather'
                      : 'Weather';
                  }
                }
                section.cards.push(
                  createSeparatorCard(
                    sectionConfig,
                    separatorGroups.length ? separatorGroups : [[]],
                    separatorStyles,
                  ),
                );
              }
              if (cards.length) {
                section.cards.push(createGrid(cards, sectionConfig));
              }
              return section.cards.length ? section : false;
            })
            .filter((section) => section);

          viewConfig.sections = applySectionColumns(sections, viewConfig.max_columns || 1);
          viewConfig.background = cssValue('background-image');
          viewConfig.type = 'sections';
          if (viewKey == 'bonbon_home') {
            viewConfig.title = dashboardName || viewConfig.title || viewKey;
            views.unshift(viewConfig);
            homeView = viewConfig;
          } else {
            if (!viewKey.startsWith('bonbon_area_')) {
              viewConfig.path = 'custom_' + viewKey;
            }
            views.push(viewConfig);
          }
        }
      });

      // The notice belongs above everything on the first view the dashboard actually shows — the home view, or
      // the first remaining view when `bonbon_home` is disabled.
      if (deprecatedOptions.length) {
        console.warn(
          `🍬 Bonbon Strategy: ${deprecatedOptions.length} deprecated config option(s), removed in v4.0.0:\n` +
            deprecatedOptions.map((notice) => `  ${notice.path} → ${notice.fix}`).join('\n'),
        );
        const noticeView = homeView || views[0];
        if (noticeView && readDismissedVersion(panelUrl) !== VERSION) {
          noticeView.sections.unshift({ cards: [createDeprecationCard(deprecatedOptions, panelUrl)] });
        }
      }

      const getInferredBubbleStyles = (card) => {
        if (!card?.type?.startsWith('custom:bubble-card')) {
          return [];
        }

        const entityId = typeof card?.entity === 'string' ? card.entity : card?.entity?.entity_id || '';
        const isToggle =
          card?.button_action?.tap_action?.action === 'toggle' ||
          (entityId && entities[entityId] && isTogglableEntity({ entity: entities[entityId] }));
        const isBinary =
          entityId.startsWith('binary_sensor.') ||
          entityId.startsWith('person.') ||
          (card?.card_type && card.card_type !== 'button') ||
          (entityId && entities[entityId] && hasBinaryState({ entity: entities[entityId] }));
        const cardType = card?.card_type || 'button';

        if (cardType === 'button' && entityId && !isToggle && !isBinary) {
          return ['bubbleButtonNonBinary'];
        }

        if (cardType === 'separator') {
          const subButtonGroups = Array.isArray(card?.sub_button?.main) ? card.sub_button.main : [];
          const flattenedSubButtons = subButtonGroups
            .map((group) => group?.group)
            .filter((group) => Array.isArray(group))
            .flat();

          return flattenedSubButtons.length ? ['bubbleSeparatorSubButtonBase'] : [];
        }

        return [];
      };

      const applyGlobalStyles = (data) => {
        if (!Array.isArray(data)) return data;
        return data.map((struct) => {
          let newStruct = { ...struct };
          if (newStruct.type && newStruct.type.startsWith('custom:bubble-card')) {
            const inferredBonbonStyles = getInferredBubbleStyles(newStruct);
            const allBonbonStyles = [...(newStruct.bonbon_styles || []), ...inferredBonbonStyles].filter(
              (styleName, index, arr) => arr.indexOf(styleName) === index,
            );

            newStruct.styles =
              styles.bubbleGlobal +
              (allBonbonStyles?.map((s) => styles[s] || '').join('\n') || '') +
              (newStruct.styles ? '\n' + newStruct.styles : '');
          }
          if (window.cardMod_patch_state) {
            if (newStruct.type) {
              // card-mod takes an object (`{ style: … }`, `{ 'ha-card': … }`) or the plain string
              // shorthand. Only a string style gets the global CSS prepended; object forms are passed
              // through unchanged, concatenating one would turn it into `[object Object]`.
              const cardMod = newStruct.card_mod;
              const cardModStyle = typeof cardMod === 'string' ? cardMod : cardMod?.style;
              if (typeof cardModStyle !== 'object' || cardModStyle === null) {
                newStruct.card_mod = {
                  ...(isPlainObject(cardMod) ? cardMod : {}),
                  style:
                    styles.cardmodGlobal +
                    (!newStruct.type.startsWith('custom:') ? styles.haCardBase : '') +
                    (newStruct.type == 'custom:mini-graph-card' ? styles.graphCard : '') +
                    (typeof cardModStyle === 'string' ? cardModStyle : ''),
                };
              }
            }
          }
          if (newStruct.type == 'custom:mini-graph-card') {
            newStruct.line_color = cssValue('primary-accent-color');
          }
          if (newStruct.elements && Array.isArray(newStruct.elements)) {
            newStruct.elements = applyGlobalStyles(newStruct.elements);
          }
          if (newStruct.cards && Array.isArray(newStruct.cards)) {
            newStruct.cards = applyGlobalStyles(newStruct.cards);
          }
          if (newStruct.sections && Array.isArray(newStruct.sections)) {
            newStruct.sections = applyGlobalStyles(newStruct.sections);
          }
          if (newStruct.type && newStruct.type == 'conditional' && newStruct.card) {
            newStruct.card = applyGlobalStyles([newStruct.card])[0];
          }
          return newStruct;
        });
      };
      const dashboard = {
        views: applyGlobalStyles(views),
      };

      return dashboard;
    } catch (e) {
      console.error(e);
      const dashboard = {
        views: [
          {
            title: 'Error',
            path: 'error',
            type: 'sections',
            max_columns: 1,
            sections: [
              {
                cards: [
                  {
                    type: 'markdown',
                    content: `**Error:** \n > ${e.message} \n\n **Stacktrace:** \n \`\`\`js \n ${e.stack} \n \`\`\``,
                  },
                ],
              },
            ],
          },
        ],
      };
      return dashboard;
    }
  }
}

// Guarded so a second import of this module (dev loader reloads, a duplicate dashboard resource) cannot throw.
if (!customElements.get('ll-strategy-bonbon-strategy')) {
  customElements.define('ll-strategy-bonbon-strategy', BonbonStrategy);
}
console.info(
  `%c 🍬 Bonbon %c Strategy %c v${VERSION} `,
  'background-color: #cfd49b;color: #000;padding: 3px 2px 3px 3px;border-radius: 14px 0 0 14px;font-family: DejaVu Sans,Verdana,Geneva,sans-serif;',
  'background-color: #8e72c3;color: #fff;padding: 3px 3px 3px 2px;font-family: DejaVu Sans,Verdana,Geneva,sans-serif;',
  'background-color: #4b4453;color: #fff;padding: 3px 3px 3px 2px;border-radius: 0 14px 14px 0;font-family: DejaVu Sans,Verdana,Geneva,sans-serif;',
);
