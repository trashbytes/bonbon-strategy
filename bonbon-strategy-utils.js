export function getWeatherIcon(weatherType) {
  switch (weatherType) {
    case 'cloudy':
      return 'mdi:weather-cloudy';
    case 'partlycloudy':
      return 'mdi:weather-partly-cloudy';
    case 'rainy':
      return 'mdi:weather-rainy';
    case 'snowy':
      return 'mdi:weather-snowy';
    case 'sunny':
      return 'mdi:weather-sunny';
    case 'clear-night':
      return 'mdi:weather-night';
    case 'fog':
      return 'mdi:weather-fog';
    case 'hail':
      return 'mdi:weather-hail';
    case 'lightning':
      return 'mdi:weather-lightning';
    case 'lightning-rainy':
      return 'mdi:weather-lightning-rainy';
    case 'pouring':
      return 'mdi:weather-pouring';
    case 'windy':
      return 'mdi:weather-windy';
    case 'windy-variant':
      return 'mdi:weather-windy-variant';
    case 'exceptional':
      return 'mdi:alert-circle-outline';
    default:
      return 'mdi:weather-cloudy';
  }
}

function hexToRGB(hex) {
  if (hex.length === 4) {
    hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
  }
  const r = parseInt(hex.slice(-6, -4), 16);
  const g = parseInt(hex.slice(-4, -2), 16);
  const b = parseInt(hex.slice(-2), 16);
  return { r: r / 255, g: g / 255, b: b / 255 };
}

// `parseInt` on a malformed hex returns NaN, which silently became `hsl(NaN, NaN%, NaN%)` and stripped the accent
// colour from every card. Only well-formed values are accepted here; callers fall back to the raw string.
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function rgbToLAB(rgb) {
  let r = rgb.r > 0.04045 ? Math.pow((rgb.r + 0.055) / 1.055, 2.4) : rgb.r / 12.92;
  let g = rgb.g > 0.04045 ? Math.pow((rgb.g + 0.055) / 1.055, 2.4) : rgb.g / 12.92;
  let b = rgb.b > 0.04045 ? Math.pow((rgb.b + 0.055) / 1.055, 2.4) : rgb.b / 12.92;

  let x = r * 0.4124 + g * 0.3576 + b * 0.1805;
  let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  let z = r * 0.0193 + g * 0.1192 + b * 0.9505;

  x /= 0.95047;
  y /= 1.0;
  z /= 1.08883;

  x = x > 0.008856 ? Math.pow(x, 1 / 3) : 7.787 * x + 16 / 116;
  y = y > 0.008856 ? Math.pow(y, 1 / 3) : 7.787 * y + 16 / 116;
  z = z > 0.008856 ? Math.pow(z, 1 / 3) : 7.787 * z + 16 / 116;

  const l = 116 * y - 16;
  const a = 500 * (x - y);
  const lab_b = 200 * (y - z);

  return { l, a, b: lab_b };
}

function labToRGB(lab) {
  let y = (lab.l + 16) / 116;
  let x = lab.a / 500 + y;
  let z = y - lab.b / 200;

  x = Math.pow(x, 3) > 0.008856 ? Math.pow(x, 3) : (x - 16 / 116) / 7.787;
  y = Math.pow(y, 3) > 0.008856 ? Math.pow(y, 3) : (y - 16 / 116) / 7.787;
  z = Math.pow(z, 3) > 0.008856 ? Math.pow(z, 3) : (z - 16 / 116) / 7.787;

  x *= 0.95047;
  y *= 1.0;
  z *= 1.08883;

  let r = x * 3.2406 + y * -1.5372 + z * -0.4986;
  let g = x * -0.9689 + y * 1.8758 + z * 0.0415;
  let b = x * 0.0557 + y * -0.204 + z * 1.057;

  r = r > 0.0031308 ? 1.055 * Math.pow(r, 1 / 2.4) - 0.055 : 12.92 * r;
  g = g > 0.0031308 ? 1.055 * Math.pow(g, 1 / 2.4) - 0.055 : 12.92 * g;
  b = b > 0.0031308 ? 1.055 * Math.pow(b, 1 / 2.4) - 0.055 : 12.92 * b;

  return {
    r: Math.max(0, Math.min(1, r)),
    g: Math.max(0, Math.min(1, g)),
    b: Math.max(0, Math.min(1, b)),
  };
}

function rgbToHSL(rgb) {
  const r = rgb.r;
  const g = rgb.g;
  const b = rgb.b;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h, s;
  const l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function getColorsFromColor(color, isDark) {
  const step = isDark ? 8 : 3;

  // An unusable value has to survive untouched: returning `hsl(NaN, NaN%, NaN%)` would silently blank the accent
  // colour everywhere. A named CSS colour therefore stays exactly what the user wrote.
  if (typeof color !== 'string' || !HEX_COLOR_PATTERN.test(color)) {
    return { activeColor: color, lightColor: color, mediumColor: color, shadeColor: color };
  }

  const rgb = hexToRGB(color);
  const lab = rgbToLAB(rgb);

  const minLightness = 75;
  const maxLightness = 100;

  const minLightnessDark = 0;
  const maxLightnessDark = 25;

  const minLightnessActive = 50;
  const maxLightnessActive = 60;

  const activeL = Math.min(Math.max(lab.l, minLightnessActive), maxLightnessActive);

  if (!isDark) {
    lab.l = Math.min(Math.max(lab.l, minLightness), maxLightness);
  } else {
    lab.l = Math.min(Math.max(lab.l, minLightnessDark), maxLightnessDark);
  }

  if (lab.l > 100 - step) {
    lab.l = 100 - step;
  }
  if (lab.l < step) {
    lab.l = step;
  }

  const lightL = Math.round(Math.min(100, lab.l * (1 + step / 100)));
  const mediumL = lab.l;
  const shadeL = Math.round(Math.max(0, lab.l * (1 - step / 100)));

  const lightRgb = labToRGB({ l: lightL, a: lab.a, b: lab.b });
  const mediumRgb = labToRGB({ l: mediumL, a: lab.a, b: lab.b });
  const shadeRgb = labToRGB({ l: shadeL, a: lab.a, b: lab.b });
  const activeRgb = labToRGB({ l: activeL, a: lab.a, b: lab.b });

  const lightHsl = rgbToHSL(lightRgb);
  const mediumHsl = rgbToHSL(mediumRgb);
  const shadeHsl = rgbToHSL(shadeRgb);
  const activeHsl = rgbToHSL(activeRgb);

  return {
    activeColor: `hsl(${activeHsl.h}, ${activeHsl.s}%, ${activeHsl.l}%)`,
    lightColor: `hsl(${lightHsl.h}, ${lightHsl.s}%, ${lightHsl.l}%)`,
    mediumColor: `hsl(${mediumHsl.h}, ${mediumHsl.s}%, ${mediumHsl.l}%)`,
    shadeColor: `hsl(${shadeHsl.h}, ${shadeHsl.s}%, ${shadeHsl.l}%)`,
  };
}

export function getAreaColors(area, index, areas, isDark, styles) {
  const step = isDark ? 8 : 3;

  // `labels` is optional in the area registry, so an area without labels must not throw here.
  for (const label of area.labels || []) {
    const hexMatch = label.match(/^(bonbon_)?color_([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (hexMatch) {
      const hexCode = `#${hexMatch[2]}`;
      return getColorsFromColor(hexCode, isDark);
    }
  }

  if (!styles.use_bonbon_colors) {
    const baseColor = isDark ? styles.card_background_color_dark : styles.card_background_color_light;

    return getColorsFromColor(baseColor, isDark);
  }

  const seed = area.area_id + String(index) + area.name;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colorIndex = Math.abs(hash % areas.length);

  const hue = (colorIndex * (360 / areas.length)) % 360;
  const saturation = isDark ? 20 : 40;
  let labLightness = isDark ? 37 : 72;

  const hslForLab = { h: hue, s: saturation, l: labLightness };

  const hh = hslForLab.h / 60;
  const c = (1 - Math.abs((2 * labLightness) / 100 - 1)) * (hslForLab.s / 100);
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r, g, b;

  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const m = labLightness / 100 - c / 2;
  const hslRgb = {
    r: Math.round((r + m) * 255) / 255,
    g: Math.round((g + m) * 255) / 255,
    b: Math.round((b + m) * 255) / 255,
  };

  const lab = rgbToLAB(hslRgb);

  const minLightness = 75;
  const maxLightness = 100;
  const minLightnessDark = 0;
  const maxLightnessDark = 25;

  if (!isDark) {
    lab.l = Math.min(Math.max(lab.l, minLightness), maxLightness);
  } else {
    lab.l = Math.min(Math.max(lab.l, minLightnessDark), maxLightnessDark);
  }

  if (lab.l > 100 - step) {
    lab.l = 100 - step;
  }
  if (lab.l < step) {
    lab.l = step;
  }

  const lightL = Math.round(Math.min(100, lab.l * (1 + step / 100)));
  const mediumL = lab.l;
  const shadeL = Math.round(Math.max(0, lab.l * (1 - step / 100)));

  const lightRgb = labToRGB({ l: lightL, a: lab.a, b: lab.b });
  const mediumRgb = labToRGB({ l: mediumL, a: lab.a, b: lab.b });
  const shadeRgb = labToRGB({ l: shadeL, a: lab.a, b: lab.b });

  const lightHsl = rgbToHSL(lightRgb);
  const mediumHsl = rgbToHSL(mediumRgb);
  const shadeHsl = rgbToHSL(shadeRgb);

  return {
    lightColor: `hsl(${lightHsl.h}, ${lightHsl.s}%, ${lightHsl.l}%)`,
    mediumColor: `hsl(${mediumHsl.h}, ${mediumHsl.s}%, ${mediumHsl.l}%)`,
    shadeColor: `hsl(${shadeHsl.h}, ${shadeHsl.s}%, ${shadeHsl.l}%)`,
  };
}

export function isObject(item) {
  return item && typeof item === 'object' && !Array.isArray(item);
}

function cloneValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item));
  }
  if (isObject(value)) {
    return Object.keys(value).reduce((acc, key) => {
      acc[key] = cloneValue(value[key]);
      return acc;
    }, {});
  }
  return value;
}

export function mergeDeep(target, ...sources) {
  const base = isObject(target) ? cloneValue(target) : {};

  return (sources || []).reduce((acc, source) => {
    if (!isObject(source)) return acc;

    const merged = { ...acc };
    for (const key of Object.keys(source)) {
      const sourceValue = source[key];
      const targetValue = merged[key];

      // An empty YAML node (`bonbon_persons:`) arrives as `null`, which means "not configured": the
      // shipped default behind it has to survive instead of being replaced by null.
      if (sourceValue === undefined || sourceValue === null) continue;

      if (isObject(sourceValue) && isObject(targetValue)) {
        merged[key] = mergeDeep(targetValue, sourceValue);
      } else {
        merged[key] = cloneValue(sourceValue);
      }
    }
    return merged;
  }, base);
}

// Section fields that accept entity selectors.
const SELECTOR_FIELDS = ['cards', 'separator_buttons', 'sub_buttons', 'inline_buttons'];
const DEFAULT_SELECTOR = 'default';

const hasDefaultSelector = (value) =>
  value === DEFAULT_SELECTOR || (Array.isArray(value) && value.some((entry) => entry === DEFAULT_SELECTOR));

function withoutDefaultSelector(value) {
  if (value === DEFAULT_SELECTOR) {
    return [];
  }
  return value.filter((entry) => entry !== DEFAULT_SELECTOR);
}

// Replaces the reserved selector `default` in the selector-bearing section fields with the shipped selector(s) of
// the same view/section/field, so a built-in section can be extended without repeating its defaults. Runs on the
// merged config before `upgradeConfig`, so legacy mappings still remove entries from the expanded default list.
export function resolveDefaultSelectors(config, defaults) {
  const views = isObject(config?.views) ? config.views : {};
  Object.keys(views).forEach((viewKey) => {
    const view = views[viewKey];
    if (!isObject(view)) return;
    const sections = isObject(view.sections) ? view.sections : {};
    Object.keys(sections).forEach((sectionKey) => {
      const section = sections[sectionKey];
      if (!isObject(section)) return;
      SELECTOR_FIELDS.forEach((field) => {
        const value = section[field];
        if (!hasDefaultSelector(value)) return;
        const fallback = defaults?.views?.[viewKey]?.sections?.[sectionKey]?.[field];
        if (fallback === undefined || fallback === null || fallback === false) {
          console.warn(
            `🍬 Bonbon Strategy: ignoring "default" in views.${viewKey}.sections.${sectionKey}.${field} — ` +
              'this section has no shipped default for it.',
          );
          section[field] = withoutDefaultSelector(value);
          return;
        }
        if (!Array.isArray(value)) {
          section[field] = cloneValue(fallback);
          return;
        }
        const expanded = [];
        value.forEach((entry) => {
          if (entry === DEFAULT_SELECTOR) {
            if (Array.isArray(fallback)) {
              expanded.push(...cloneValue(fallback));
            } else {
              expanded.push(cloneValue(fallback));
            }
          } else {
            expanded.push(entry);
          }
        });
        section[field] = expanded;
      });
    });
  });
  return config;
}

// Parts of a `name_<parts>` label / `name_parts` section option, longest first so `parent_device` is not split into
// `parent` + `device`.
const NAME_PART_TOKENS = ['parent_device', 'device', 'area', 'floor', 'entity'];

// Parses a name part list into a Home Assistant name config array. Accepted input: a string of tokens joined by
// underscores (`entity`, `area_device_entity`) or an array of token strings (`['area', 'device', 'entity']`).
// Returns null for empty / false / null / undefined, and false for an invalid value: an unknown or non-string token,
// a malformed string, or any other type. Callers distinguish "unset" (null) from "invalid" (false).
export function parseNameParts(value) {
  if (value === undefined || value === null || value === false || value === '') {
    return null;
  }
  let tokens;
  if (Array.isArray(value)) {
    tokens = value;
  } else if (typeof value === 'string') {
    // Greedy tokeniser, longest token first, so multi-word parts such as `parent_device` are not split at their own
    // underscore (`split('_')` would turn it into `parent` + `device`).
    tokens = [];
    let rest = value;
    if (rest.endsWith('_') || rest.startsWith('_')) {
      return false;
    }
    while (rest) {
      const token = NAME_PART_TOKENS.find((candidate) => rest === candidate || rest.startsWith(candidate + '_'));
      if (!token) {
        return false;
      }
      tokens.push(token);
      rest = rest.slice(token.length).replace(/^_/, '');
    }
  } else {
    return false;
  }
  if (!tokens.length || !tokens.every((token) => NAME_PART_TOKENS.includes(token))) {
    return false;
  }
  return tokens.map((token) => ({ type: token }));
}

// Splits the part list of a `name_<parts>` (or `bonbon_name_<parts>`) label with the shared `parseNameParts`
// tokenizer. Returns null when the label is not a name label at all, and false when it looks like one but cannot be
// tokenised (`name_foo`, `name_`, `name_entity_unknown`), so the caller can warn and ignore it.
export function parseNameLabel(label) {
  if (typeof label !== 'string') {
    return null;
  }
  const match = label.match(/^(?:bonbon_)?name_(.*)$/);
  if (!match) {
    return null;
  }
  return parseNameParts(match[1]);
}

export function normalizeSectionColumn(column) {
  if (column === undefined || column === null || column === 'auto') {
    return 'auto';
  }

  const parsedColumn = Number(column);
  return Number.isInteger(parsedColumn) && parsedColumn > 0 ? parsedColumn : 'auto';
}

export function applySectionColumns(sections, maxColumns) {
  const cleanSection = ({ bonbon_column, ...section }) => section;
  const viewMaxColumns = Number(maxColumns) || 1;

  if (viewMaxColumns <= 1) {
    return sections.map(cleanSection);
  }

  const fixedSections = sections.filter(
    (section) => Number.isInteger(section.bonbon_column) && section.bonbon_column > 0,
  );

  if (!fixedSections.length) {
    return sections.map(cleanSection);
  }

  const groupedByColumn = fixedSections.reduce((acc, section) => {
    const column = section.bonbon_column;
    (acc[column] ??= []).push(section);
    return acc;
  }, {});

  const groupedSections = Object.keys(groupedByColumn)
    .map(Number)
    .sort((a, b) => a - b)
    .map((column) => {
      const columnSections = groupedByColumn[column];
      // Sections that share a fixed column are emitted as one section, so their generated card-mod styles (the
      // `display` and `margin` variables used by `:hide()` and the row gap) have to survive the merge.
      const cardModStyle = columnSections
        .map((section) => section.card_mod?.style)
        .filter((style) => typeof style === 'string' && style)
        .join('\n');
      return {
        cards: columnSections.flatMap((section) => section.cards),
        ...(cardModStyle ? { card_mod: { style: cardModStyle } } : {}),
      };
    });

  const autoSections = sections.filter((section) => section.bonbon_column === 'auto').map(cleanSection);

  return [...groupedSections, ...autoSections];
}

export function upgradeConfig(config) {
  // What the deprecated section `prefix` value meant in `name_parts` terms: the old runtime prepend put the prefix in
  // front of the legacy name (device + entity), which is exactly the composition mapped here.
  const PREFIX_NAME_PARTS = {
    area: ['area', 'device', 'entity'],
    floor: ['floor', 'area', 'device', 'entity'],
    device: ['device', 'entity'],
  };

  // A deprecated option removes one entry from a section list, which may also be a single selector,
  // `false` or unset.
  const withoutEntry = (value, entry) => {
    if (Array.isArray(value)) {
      return value.filter((c) => c != entry);
    }
    return value === entry ? [] : value;
  };

  // `views.bonbon_home: false` / `views.bonbon_area: false` is the obvious way to switch a built-in view off,
  // and it is what an empty YAML node leaves behind. The mappings below must not assume the section exists —
  // doing so took the whole dashboard down with a TypeError instead of just skipping the upgrade.
  const viewSection = (viewKey, sectionKey) => {
    const view = config?.views?.[viewKey];
    if (!isObject(view)) {
      return null;
    }
    const sections = view.sections;
    if (!isObject(sections)) {
      return null;
    }
    const section = sections[sectionKey];
    return isObject(section) ? section : null;
  };

  const bonbon_weather = viewSection('bonbon_home', 'bonbon_weather');
  if (bonbon_weather && bonbon_weather.show_weather_card) {
    bonbon_weather.cards = bonbon_weather.weather_entity_id
      ? bonbon_weather.weather_entity_id == 'auto'
        ? 'weather.*'
        : bonbon_weather.weather_entity_id || bonbon_weather.cards
      : 'weather.*';
    // `show_forecast` is passed through to the weather card's `forecast_type`, which HA validates against
    // `daily | hourly | twice_daily` (a `true` there makes the card's forecast subscription fail, so the card
    // renders without a forecast). The boolean form is HA's old "yes, show me a forecast" and the editor maps it
    // to `daily`; this keeps the same shape.
    const forecast = bonbon_weather.show_weather_card || bonbon_weather.show_forecast;
    bonbon_weather.show_forecast = forecast === true ? 'daily' : forecast;
  } else if (bonbon_weather && bonbon_weather.weather_entity_id) {
    // `weather_entity_id` used to pick the entity of the minified weather separator. The section's name, icon and
    // `show_if_empty` are defaults in `defaultConfig` now — mapping them here again would override user config.
    bonbon_weather.separator_buttons =
      bonbon_weather.weather_entity_id == 'auto' ? 'weather.*' : bonbon_weather.weather_entity_id;
  }

  const bonbon_areas = viewSection('bonbon_home', 'bonbon_areas');
  if (bonbon_areas && bonbon_areas.show_temperature === false) {
    bonbon_areas.inline_buttons = withoutEntry(bonbon_areas.inline_buttons, 'area.temperature_entity_id');
  }
  if (bonbon_areas && bonbon_areas.show_humidity === false) {
    bonbon_areas.inline_buttons = withoutEntry(bonbon_areas.inline_buttons, 'area.humidity_entity_id');
  }
  if (bonbon_areas && bonbon_areas.show_co2 === false) {
    bonbon_areas.inline_buttons = withoutEntry(
      bonbon_areas.inline_buttons,
      'sensor.*[device_class=carbon_dioxide][unit_of_measurement=ppm]',
    );
  }
  if (bonbon_areas && bonbon_areas.show_floor_lights_toggle !== undefined) {
    bonbon_areas.separator_combine_lights = bonbon_areas.show_floor_lights_toggle;
    if (bonbon_areas.separator_combine_lights === false) {
      bonbon_areas.separator_buttons = false;
    }
  }
  if (bonbon_areas && bonbon_areas.show_area_lights_toggle !== undefined) {
    bonbon_areas.sub_combine_lights = bonbon_areas.show_area_lights_toggle;
    if (bonbon_areas.sub_combine_lights === false) {
      bonbon_areas.sub_buttons = false;
    }
  }

  const bonbon_environment = viewSection('bonbon_area', 'bonbon_environment');
  if (bonbon_environment && bonbon_environment.show_temperature === false) {
    bonbon_environment.cards = withoutEntry(bonbon_environment.cards, 'area.temperature_entity_id');
  }
  if (bonbon_environment && bonbon_environment.show_humidity === false) {
    bonbon_environment.cards = withoutEntry(bonbon_environment.cards, 'area.humidity_entity_id');
  }
  if (bonbon_environment && bonbon_environment.show_co2 === false) {
    bonbon_environment.cards = withoutEntry(
      bonbon_environment.cards,
      'sensor.*[device_class=carbon_dioxide][unit_of_measurement=ppm]',
    );
  }
  const bonbon_lights = viewSection('bonbon_area', 'bonbon_lights');
  if (bonbon_lights && bonbon_lights.show_area_lights_toggle !== undefined) {
    bonbon_lights.separator_combine_lights = bonbon_lights.show_area_lights_toggle;

    if (bonbon_lights.separator_combine_lights === false) {
      bonbon_lights.separator_buttons = false;
    }
  }

  // Deprecated section `prefix`: mapped onto `name_parts` for every section that sets a known value and has no
  // `name_parts` of its own (an explicit `name_parts` wins). Only a truthy string in the lookup is mapped; an
  // unknown value used to do nothing at runtime and is left alone. The key is dropped from every section afterwards
  // so nothing downstream can act on it a second time.
  Object.values(config?.views || {}).forEach((view) => {
    if (!isObject(view) || !isObject(view.sections)) {
      return;
    }
    Object.values(view.sections).forEach((section) => {
      if (!isObject(section) || section.prefix === undefined) {
        return;
      }
      const mapped = PREFIX_NAME_PARTS[section.prefix];
      if (section.name_parts === undefined && mapped) {
        section.name_parts = mapped;
      }
      delete section.prefix;
    });
  });
  return config;
}

// Options that still work but are slated for removal in v4.0.0. Every entry must have a matching mapping in
// `upgradeConfig` (or, for `actions`, in `createButtonCard`), so the deprecation notice and the back-compat
// layer cannot drift apart. The fix is computed from the section that carries the option: it names the exact key
// the upgrade writes and, where the value matters, quotes the replacement with the value the user actually set.
// Backticks mark inline code in the dashboard notice; keep them around the identifiers.
const inlineListFor = (sectionKey) => (sectionKey === 'bonbon_areas' ? 'inline_buttons' : 'cards');

// Only `false` does anything for these options — it drops one entry from the section's selector list, and `true`
// is exactly the shipped default. So a `true` line is a no-op and can just go, while a `false` line has to be
// replaced by the list without that entry (the entry ships in the defaults and would otherwise come back).
const describeHiddenEntry = (sectionKey, value, selector) => {
  const list = inlineListFor(sectionKey);
  if (value !== false) {
    return 'no effect (only `false` removes the entry), so this line can be deleted';
  }
  return `delete this line and drop \`${selector}\` from \`${list}\` — it ships in the defaults otherwise`;
};

// The two toggles copy their value into the new option, and `false` also clears the buttons container — without
// that second key the empty separator stays on the dashboard.
const describeCombineLights = (target, value) => {
  const lines = [`replace with \`${target}: ${value === true ? 'always' : value}\``];
  if (value === false) {
    lines.push(`plus \`${target === 'sub_combine_lights' ? 'sub_buttons' : 'separator_buttons'}: false\``);
  }
  return lines.join(' ');
};

const deprecatedSectionOptions = {
  show_graphs: (sectionKey) =>
    `replace it with two \`card_variants\` entries, \`'sensor.*[section=${sectionKey}]'\` and ` +
    `\`'binary_sensor.*[section=${sectionKey}]'\`, both of type \`custom:mini-graph-card\``,
  show_forecast: (sectionKey, value) =>
    value === true
      ? `replace it with a \`card_variants\` entry \`'weather.*[section=${sectionKey}]'\` with ` +
        '`show_forecast: true` and `forecast_type: daily`'
      : value === false
        ? 'no effect, so this line can be deleted — the section only shows a forecast when `cards: weather.*` is set'
        : `put the label \`forecast_${value}\` on the weather entity — that variant ships and wins over the section`,
  show_weather_card: () => 'replace it with `cards: weather.*` in that section',
  weather_entity_id: () => 'put the entity in `separator_buttons` (minified separator) or `cards` (full card)',
  show_temperature: (sectionKey, value) => describeHiddenEntry(sectionKey, value, 'area.temperature_entity_id'),
  show_humidity: (sectionKey, value) => describeHiddenEntry(sectionKey, value, 'area.humidity_entity_id'),
  show_co2: (sectionKey, value) =>
    describeHiddenEntry(sectionKey, value, 'sensor.*[device_class=carbon_dioxide][unit_of_measurement=ppm]'),
  show_floor_lights_toggle: (sectionKey, value) => describeCombineLights('separator_combine_lights', value),
  show_area_lights_toggle: (sectionKey, value) =>
    describeCombineLights(sectionKey === 'bonbon_areas' ? 'sub_combine_lights' : 'separator_combine_lights', value),
  prefix: () =>
    'use `name_parts` (e.g. `name_parts: entity`) — `prefix` is mapped automatically',
};

// Reports every deprecated option of the *user* config together with its replacement. It has to run on the raw
// config, before the merge: `upgradeConfig` derives keys from the legacy ones (`show_weather_card` writes
// `show_forecast`) and would otherwise report the same option twice. Only section-level keys are inspected, so
// `show_forecast` on a `weather-forecast` card is not mistaken for the deprecated section option.
export function findDeprecatedOptions(userConfig) {
  if (!userConfig || typeof userConfig !== 'object') {
    return [];
  }

  const notices = [];
  if (isObject(userConfig.actions) && Object.keys(userConfig.actions).length) {
    notices.push({
      path: 'actions',
      fix: 'move the per-domain actions into `card_variants` (`tap_action` / `button_action`)',
    });
  }

  Object.entries(userConfig.views || {}).forEach(([viewKey, view]) => {
    Object.entries(view?.sections || {}).forEach(([sectionKey, section]) => {
      if (!isObject(section)) {
        return;
      }
      Object.keys(deprecatedSectionOptions).forEach((option) => {
        if (section[option] === undefined) {
          return;
        }
        notices.push({
          path: `views.${viewKey}.sections.${sectionKey}.${option}`,
          fix: deprecatedSectionOptions[option](sectionKey, section[option]),
        });
      });
    });
  });

  return notices;
}

// Bubble draws the range fill as an inline transform and publishes no variable for its position, so the
// value readout cannot be inverted from CSS alone. Pointer events pass through the card's shadow tree, which
// lets us find the slider under the finger and compare both boxes; the stylesheet then recolours the readout
// via [data-bonbon-value-on-fill]. Runs once per frontend load.
export function trackSliderValueContrast() {
  const sync = (slider) => {
    const fill = slider.querySelector('.bubble-range-fill');
    const value = slider.querySelector('.bubble-range-value');
    if (!fill || !value) return;
    const valueBox = value.getBoundingClientRect();
    if (!valueBox.width) return;
    const fillBox = fill.getBoundingClientRect();
    // Switch only once the fill has passed the middle of the readout, so the colour does not flip while the
    // edge is still creeping up on the digits.
    const covered = fillBox.right >= valueBox.left + valueBox.width / 2 && fillBox.left <= valueBox.right;
    value.toggleAttribute('data-bonbon-value-on-fill', covered);
  };

  const handle = (event) => {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    // The pointer never reaches the slider element itself (Bubble binds the drag to the button container and
    // the slider sits under the background), so the card is the only reliable anchor in the path.
    const card = path.find((node) => node.tagName === 'BUBBLE-CARD');
    const slider = card && card.shadowRoot && card.shadowRoot.querySelector('.bubble-range-slider');
    if (slider) sync(slider);
  };

  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    document.addEventListener(type, handle, { capture: true, passive: true });
  }
}
