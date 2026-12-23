# 🍬 Bonbon Strategy

Bonbon Strategy is a Home Assistant strategy which automatically generates a colorful dashboard using Bubble Cards. It's fully featured right out of the gate but can be expanded and customized.

<img width="4270" alt="preview" src="preview.png?v=3" />

- Left: Home View (with Atmospheric Weather Card, which has been deleted after a lot of enshittification, unfortunately)
- Middle: Area View (with [Mini Graph Card](https://github.com/kalkih/mini-graph-card))
- Right: Custom View (with `binary_sensor.*contact[device_class=door]` and `...[device_class=window]`)

## Preparations

Bonbon Strategy works best with a well-organized Home Assistant setup:

- **Floors and Areas**: Properly define your floors and areas with descriptive names and appropriate icons, order them appropriately
- **Devices and Entities**: Assign devices and/or entities to their respective areas
- **Organization**: Use the standard Home Assistant features like the Visibility toggle or the labels system to order your entities and control visibility

By default, disabled and hidden entities won't be displayed in Bonbon Strategy. However, you can override this behavior using attribute selectors in your custom sections and cards. For example, `[hidden=*]` includes all entities regardless of hidden status, and `[entity_category=*]` includes diagnostic entities that are typically hidden.

See the **Wildcards and attribute selectors** section for more details on how to include hidden and diagnostic entities.

## Supported features

These features and domains are included by default and will "just work".

- Weather
- Persons
- Favorites (add the label `favorite` to an entity)
- Floors
- Areas (add the label `hidden` to hide an area, or `color_XXXXXX` to set a custom color)
- Vacuums and Lawn Mowers
- Locks
- Temperature, Humidity and CO2
- Scenes and Scripts
- Lights (dimmable lights as brightness sliders, others as toggles)
- Switches and Buttons
- Media Players
- Climate (HVAC), Fans and Humidifiers
- Covers (Shutters & Shades)
- Openings (Doors & Windows)
- Valves and Water Heaters
- Miscellaneous (almost everything that isn't part of the above)
- Custom views, sections and cards (see configuration)

You can hide anything with the label `hidden` or by disabling the `Visible` setting.

All entities are ordered alphabetically by default but are grouped by device, if they are in the same section.

You can override the order of entities by adding labels like `order_<number>`. They will be sorted in ascending order.

To sort entities in several different views and/or sections independently and differently from each other, you can add more specific labels like `order_bonbon_home_<number>`, `order_<area_id>_<number>`, `order_<view_key>_<number>`, `order_bonbon_home_<section_key>_<number>`, `order_<area_id>_<section_key>_<number>` or `order_<view_key>_<section_key>_<number>` etc. A greater specificity gives it a higher priority and will thus override lower priority labels. `<view_key>` is the key a view is configured under: `bonbon_home` for the built-in home view and the plain key (e.g. `diagnostics`) for a custom view — area views answer to the area id.

You can add the label `nightlight` to lights to exclude them from area and floor toggles.

Lights that report dimming support are rendered as Bubble Card sliders, all other lights as toggles. Dimming support is read from the light's `supported_color_modes`, so it also works while the light is off. Custom YAML cards keep their own `button_type`. Combined light toggles are placed at the right end of a separator or area-card sub-button row, after any other domain's buttons.

You can add the label `graph` to render the entity using Mini Graph Card instead of Bubble Card (if installed).

### Entity names

Card names follow Home Assistant's composed entity display names (HA 2026.11+): by default the name is the HA
display name (`parent_device`, `device` and the entity's own name, joined by spaces, as configured in the entity
registry). Built-in Home Assistant cards like `weather-forecast` resolve the name live in HA; custom cards (Bubble
Card, Mini Graph, any `custom:` card) only take a string, so they get a snapshot computed when the dashboard is
generated. On an older Home Assistant without the composed-name formatter the legacy `friendly_name` is used.

Add a label to the entity (or its device) to override the part composition. The parts after `name_` are combined with
underscores in the order you want them shown:

| Label | Parts |
| --- | --- |
| `name_entity` | the entity's own name only |
| `name_device_entity` | device name and entity name |
| `name_area_entity` | area name and entity name |
| `name_floor_area_device_entity` | floor, area, device and entity name |
| `name_area_device` | area and device name (no entity name) |

Available parts in a name label: `parent_device`, `device`, `area`, `floor`, `entity` (a `{ type: 'text', text: '...' }`
part is available in `card_variants`, see below). If several name labels match (entity labels win over device labels,
and the first one in list order within each), the first is used and a warning is logged to the console. A label
whose parts cannot be tokenised is ignored with a console warning. On an older Home Assistant name labels are
ignored.

**Section `name_parts`.** Instead of labelling every entity, a section can set the name composition for all its
cards with the `name_parts` option. It accepts the same parts in three equivalent forms:

```yaml
views:
  bonbon_area:
    sections:
      bonbon_lights:
        name_parts: entity # single token
      my_sensors:
        name_parts: area_device_entity # underscore-separated tokens
      my_other_section:
        name_parts: [area, device, entity] # array of tokens
      my_default_section:
        name_parts: false # off, use the HA default
```

The parts are combined in the order written, exactly like a `name_<parts>` label: `parent_device`, `device`, `area`,
`floor`, `entity`. A value with an unknown part is ignored with one console warning naming the offending value (it
then behaves as if `name_parts` were not set). On an older Home Assistant without the composed-name formatter,
section `name_parts` and labels have no effect and the legacy `friendly_name` is used.

**Name precedence** for every card, sub-button and the `name: auto` weather separator title:

1. an explicit `name` in the matching `card_variants` entry (or the card's YAML) — always wins;
2. a `name_*` / `bonbon_name_*` label on the entity or its device (`name_entity` etc.);
3. the section's `name_parts` option;
4. Home Assistant's default name (`parent_device`, `device` and the entity name, as HA composes it).

Built-in HA cards take the name config array of steps 2 and 3 as-is so HA resolves it live; custom cards and
sub-buttons (strings only) get it converted with `hass.formatEntityName` at generate time (falling back to the
entity's prepared display name when no state or formatter is available).

Entity sorting is not affected by `name_parts` or name labels — `entity.name` stays the label/HA-default display name.

### Area and floor labels

Assign an entity to an area or a floor with a label instead of (or overriding) the Home Assistant registry — useful
for entities that belong on a floor separator or in an area view without being assigned to a room:

| Label | Effect |
| --- | --- |
| `area_<area_id>` | places the entity in that area; its floor follows the area unless a floor label overrides it |
| `floor_<floor_id>` | places the entity on that floor without an area |
| `bonbon_area_<area_id>`, `bonbon_floor_<floor_id>` | the `bonbon_`-prefixed aliases |

Labels are overrides, as they are for names, colors and ordering: a matching label wins over the area/floor the
registry assigns (entity labels win over device labels, the first matching label in list order wins). A floor label
also wins over the floor derived from the area. The `<id>` must be an existing area/floor id; an unknown id is
ignored with one console warning, and several matching labels are reported once with the label that is used.

You can add the prefix `bonbon_` to any of these labels (including the `name_<parts>` ones) in case they interfere
with your setup.

## Dependencies

This dashboard strategy needs [Bubble Card](https://github.com/Clooos/Bubble-Card).

[Mini Graph Card](https://github.com/kalkih/mini-graph-card) and [Card Mod](https://github.com/thomasloven/lovelace-card-mod) are highly recommended, but optional.

Please check the respective repositories on how to install them and do that, before you proceed.

## Installation

Bonbon Strategy can be installed manually or by using HACS. If you choose to use HACS you can instally any updates with a single click! It's the recommended way to use Bonbon Strategy.

### With HACS (recommended):

1. Make sure Bubble Card is installed!
2. Open HACS > `⋮` > `Custom repositories` type `https://github.com/trashbytes/bonbon-strategy` and select `Dashboard` then add
3. Search for `Bonbon Strategy`, make sure that you have no filters set
4. Click `Download` and install
5. Go to `Settings` > `Dashboards` > `Add dashboard` > `New empty dashboard` then create
6. Go to the new `Dashboard` > `✎` > `Raw configuration`, paste the configuration from below, then save
7. Clear your frontend cache!

### Without HACS:

1. Make sure Bubble Card is installed!
2. Download `bonbon-strategy.js`, `bonbon-strategy-builders.js`, `bonbon-strategy-config.js`, `bonbon-strategy-entities.js`, `bonbon-strategy-styles.js`, `bonbon-strategy-templates.js`, `bonbon-strategy-utils.js`,
3. Place them in `<config>/www/` (restart HA if `/www` didn't exist!)
4. Go to `Settings` > `Dashboards` > `⋮` > `Resources` > `Add resource` and enter `/local/bonbon-strategy.js` (the other files will be loaded automatically)
5. Go to `Settings` > `Dashboards` > `Add dashboard` > `New empty dashboard` then create
6. Go to the new `Dashboard` > `✎` > `Raw configuration`, paste the configuration from below, then save
7. Clear your frontend cache!

Done!

## Configuration

Add this to your dashboard configuration. The strategy uses sensible defaults, so you only need to override the settings you want to change.

### Minimum default config

Use this if you just want to get it up and running. Everything uses sensible defaults.

```yaml
strategy:
  type: custom:bonbon-strategy
```

### Customization and translations

Use this if you want to translate the sections into your language and have a great starting point to start customizing, as all built-in views and sections are already here and can be easily changed/expanded.

```yaml
strategy:
  type: custom:bonbon-strategy
  options:
    views:
      bonbon_home:
        sections:
          bonbon_weather:
            name: 'Wetter'
          bonbon_persons:
            name: 'Personen'
          bonbon_favorites:
            name: 'Favoriten'
          bonbon_areas:
            name: 'Bereiche'
          bonbon_robots:
            name: 'Roboter'
          bonbon_security:
            name: 'Sicherheit'
      bonbon_area:
        sections:
          bonbon_environment:
            name: 'Raumklima'
          bonbon_scenes:
            name: 'Szenen & Skripte'
          bonbon_lights:
            name: 'Beleuchtung'
          bonbon_switches:
            name: 'Schalter & Taster'
          bonbon_media:
            name: 'Media Player'
          bonbon_climate:
            name: 'Heizung & Klima'
          bonbon_covers:
            name: 'Rollläden & Beschattung'
          bonbon_openings:
            name: 'Fenster & Türen'
          bonbon_valves:
            name: 'Wasser'
          bonbon_miscellaneous:
            name: 'Sonstiges'
```

### Configuration Structure

Now let's get into how it works, but do not use this as your config, as it's generic example code. Pick the parts you need, understand how they work, change them to suit your needs and then selectively add them to your config. Make sure to properly indent everything!

Anything you leave out — or leave empty, like a bare `bonbon_persons:` — keeps the shipped default.

```yaml
strategy:
  type: custom:bonbon-strategy
  options:
    # Global styling options
    styles:
      use_bonbon_colors: true # use auto-generated area colors (true) or use card background colors (false)
      primary_accent_color: '#009ac7' # primary accent color used for "on" states (in HEX)
      card_background_color_light: '#fff' # card background color for light mode (in HEX)
      card_background_color_dark: '#222' # card background color for dark mode (in HEX)
      card_text_color_light: '#111' # card text color for light mode (in HEX)
      card_text_color_dark: '#eee' # card text color for dark mode (in HEX)
      background_image_light: null # background image for light mode (null | path/to/image)
      background_image_dark: null # background image for dark mode (null | path/to/image)

    # The shared skeleton of every generated Bubble Card (see "Card variants" below for details)
    card_defaults:
      type: custom:bubble-card
      card_type: button
      button_type: state
      show_state: true
      use_accent_color: true
      button_action:
        tap_action:
          action: more-info
      entity: entity.entity_id

    # Card variants: entity selector -> what differs from `card_defaults`
    card_variants:
      'light.*':
        button_type: switch
        button_action:
          tap_action:
            action: toggle
        show_last_changed: true

    # Button actions (deprecated, use `card_variants` instead)
    actions:
      default: # the default config all domains, you can add overrides per domain (note: only applies to default Bubble Cards, doesn't apply to Graphs, Weather-Forecasts or custom cards)
        icon: none # action on icon tap ('auto' | 'toggle' | 'more-info' | 'none')
        button: auto # action on button tap ('none' | 'toggle' | 'more-info' | 'auto')

    # View definitions
    views:
      view_key:
        max_columns: 1 # max grid columns for this view
        icon: mdi:icon-name # icon for this view
        sections:
          section_key:
            # Common section properties
            name: 'Display Name'
            icon: 'mdi:icon-name'
            column: auto # fixed view column (1..n) or auto, will be stacked on mobile
            order: 1 # sort order, ascending, if a fixed column is assigned ordering is limited to that column
            disabled: false # disable entire section
            hide_separator: false # hide separator bar above section
            min_columns: 1 # minimum columns when rendering
            max_columns: 2 # maximum columns when rendering
            separator_buttons: null # buttons to add to a separator
            name_parts: [area, device, entity] # compose card names of this section from these parts (# `entity`, `area`, `floor`, `device`, `parent_device`; e.g. `entity` or `area_entity`; `false` = HA default)
            show_graphs: false # deprecated, use a `[section=...]` variant instead
            show_forecast: false # deprecated, use a `[section=...]` variant instead
            prefix: false # deprecated, mapped to `name_parts` automatically (still works until v4.0.0)
            cards: # cards and entities
              - entity_id
              - light.*
              - binary_sensor.*[device_class=door]
              - etc.

      # Feature-specific properties (depending on section type) that could use explaining

      bonbon_home:
        sections:
          bonbon_areas:
            separator_buttons: light.*:not([label=nightlight]) # lights to be included on floor separators, floor_id is implied if missing
            separator_combine_lights: 'when-on' # smartly combine the light.* entries into a single toggle on floor separators ('when-on' | 'always' | false), every other entity stays a normal button
            sub_buttons: light.*:not([label=nightlight]) # lights to be included on area cards, area_id is implied if missing
            sub_combine_lights: 'when-on' # smartly combine the light.* entries into a single toggle on area cards ('when-on' | 'always' | false), every other entity stays a normal button

      bonbon_area:
        sections:
          bonbon_lights:
            separator_buttons: light.*:not([label=nightlight]) # lights to be included on separator, area_id is implied if missing
            separator_combine_lights: 'always' # smartly combine the light.* entries into a single toggle on separator ('when-on' | 'always' | false), every other entity stays a normal button
```

### Entities and Cards

In the `cards` arrays, you can specify entities and cards in two ways: You can use entity selectors as well as YAML cards and even mix and match both options.

### Entity selectors

Use strings or an array of strings with wildcards and filters to automatically match entities:

Entity selectors use wildcards and CSS-like attribute filters to match entities precisely. You'll use this syntax throughout your configuration in `cards`, `separator_buttons`, `sub_buttons`, `inline_buttons`.

**Wildcard syntax:**

- `light.*` matches all lights
- `sensor.*battery` matches sensors with entity IDs ending in "battery"
- `*temperature*` matches any entity with "temperature" in the ID

**Attribute selector syntax:**

**Existence checks:**

- `[attribute]` - Attribute exists **and has a truthy value** (excludes `null`, `false`, `0`, empty strings/arrays)
- `[attribute=*]` - Attribute exists with **any value** including falsy ones

**Value matching (supports pipe `|` for OR logic):**

- `[attribute=value]` - Exact match (case-insensitive)
- `[attribute*=substring]` - Contains substring
- `[attribute^=prefix]` - Starts with prefix
- `[attribute$=suffix]` - Ends with suffix

**Multiple filters (AND logic):**

- `[filter1][filter2][filter3]` - all must match

**Pseudo functions:**

- `:not(<selector>)` - excludes entities matching `<selector>` at startup
- `:hide(<selector>)` - dynamically hides entities matching `<selector>` at runtime (only supported in `cards`)

Note: While you can chain pseudo functions, you cannot nest them!

**Default filtering behavior:**

By default, Bonbon Strategy:

- Excludes hidden entities (use `[hidden=*]` to include)
- Excludes diagnostic and config entities (use `[entity_category=*]` to include)

To explicitly and only select hidden or diagnostic and config entities:

- `[hidden]` - Select only hidden entities
- `[entity_category=diagnostic|config]` - Select only diagnostic and config entities

**Examples:**

```yaml
cards:
  - light.* # all lights
  - light.*:not([label=nightlight|ambientlight]):hide([state=off]) # all lights, that are not marked as nightlight or ambient light, which are currently turned on
  - sensor.*battery # sensors with entity IDs ending in "battery"
  - sensor.*battery:hide([state>10]) # sensors with entity IDs ending in "battery" and a battery level below 10
  - light.*[brightness=*] # dimmable lights
  - binary_sensor.*contact[device_class=door|window]:not([label=indoors]):hide([state=off]) # Doors or windows, excluding those marked as indoors, that are currently open
  - <device_id> # all entities of a specific device
```

**Important note:**

`:not()` will exclude entities matching the selector inside entirely and `:hide()` will include them, but hide them dynamically instead. While you can also use things like `[state=on]` directly in the selector, everything not inside `:hide()` will be evaluated only once and will not respond to changes without reloading the dashboard. It is more performant, however, and may be a sensible choice for entities which don't change their state often or if you never leave your dashboard open for long.

Keep in mind, that entities hidden by `:hide()` are technically always on the dashboard. If you use more than one column then the section with its separator (if enabled) and spacing will always be there, even if no buttons are currently visible in that section.

The `hide()` pseudo function also only works in `cards` and will always generate standard Bubble Cards. For custom cards you can use [conditional cards](https://www.home-assistant.io/dashboards/conditional/), which should still get basic Bonbon styling. For more complex solutions you can use [auto-entities](https://github.com/thomasloven/lovelace-auto-entities), but because of how it's built, Bonbon styling will not be applied (yet?), so it's not recommended.

### Extending a built-in section

Built-in sections ship with selector defaults. To add entries without repeating the shipped selector, put the
reserved token `default` into `cards`, `separator_buttons`, `sub_buttons` or `inline_buttons` — as the whole value
or as an entry in a list:

```yaml
views:
  bonbon_area:
    sections:
      bonbon_lights:
        cards:
          - default # expands to the shipped `light.*`
          - sensor.wohnzimmer_light_level
        separator_buttons:
          - default # expands to the shipped light selector (minus nightlights)
          - light.*[label=ambient]
```

The token is replaced while the dashboard is generated by the shipped default of the same view, section and
field; a list default is spliced in at that position. Everything else stays a normal selector, so `[label=default]`
or `light.*default*` are unaffected. It only works where the section has a shipped default — in a custom section
(or a field without a default) the token is dropped with one console warning. `card_variants` keys have no default
and do not support the token.

### Card variants

Every card that Bonbon generates for a single entity comes from a **card variant**. A variant is matched to an
entity by an entity selector, and `card_defaults` is the shared skeleton it is merged over. This replaces the
built-in, hard-coded card construction: weather forecasts, graphs and Bubble Cards all come from here.

`card_variants` (top level of `options`) is an ordered map of `entity selector -> card definition`. There is
exactly one map: variants that should only apply in one view or section say so in the selector with `[view=...]`
or `[section=...]`.

`card_defaults` holds what every Bubble Card shares — `type`, `card_type`, `button_type`, `entity` and the default
`more-info` button action — so a variant only lists what differs from it:

```yaml
card_defaults:
  type: custom:bubble-card
  card_type: button
  button_type: state
  show_state: true
  use_accent_color: true
  button_action:
    tap_action:
      action: more-info
  entity: entity.entity_id

card_variants:
  # lights only differ in the button type and the toggle action ...
  'light.*':
    button_type: switch
    button_action:
      tap_action:
        action: toggle
    show_last_changed: true
  # ... dimmable lights are brightness sliders
  'light.*[supported_color_modes*=brightness|color_temp|hs|xy|rgb|rgbw|rgbww|white]':
    button_type: slider
    button_action:
      tap_action:
        action: toggle
    show_last_changed: true
  # an empty variant is a plain card_defaults card
  'sensor.*': {}

  # cards that are not Bubble Cards keep their own shape and inherit nothing
  'sensor.*[section=bonbon_environment]':
    type: custom:mini-graph-card
    height: 56
    entities:
      - entity: entity.entity_id
        show_line: false
```

**Names.** No `name` is shipped in `card_defaults` or in the card variants: a card without a `name` gets a name by
the rules below. Set `name` in a variant to override that per card:

- A **string** works on every card type (placeholders are resolved as usual) and is used verbatim. On a custom card
  it is the displayed name; on a built-in card HA shows it as the card title.
- A **Home Assistant name config** — one part `{ type: 'entity' | 'device' | 'parent_device' | 'area' | 'floor' }` or
  `{ type: 'text', text: '...' }`, or an array of such parts — is only passed through to built-in HA cards
  (everything whose `type` does not start with `custom:`, e.g. `weather-forecast`), which resolve it live in HA.
  Custom cards (Bubble Card, Mini Graph or any other `custom:` card) cannot take a name config; the parts are
  joined into a string snapshot with `hass.formatEntityName` when the dashboard is generated.
- If a variant sets no `name`: a `name_*` label on the entity (or its device) wins, then the section's `name_parts`
  option; a built-in card passes that config through for HA to resolve live, a custom card shows the composition
  formatted into a string at generate time; with neither, built-in cards show HA's default composed name and custom
  cards the entity's composed display name.

```yaml
card_variants:
  'weather.*[section=bonbon_weather]':
    type: weather-forecast
    entity: entity.entity_id
    name:
      - type: area
      - type: entity
  'light.*[section=my_custom_section]':
    type: custom:bubble-card
    card_type: button
    name: 'Ceiling' # custom cards: a string only
```

**Icon and button actions.** A Bubble Card button has two action targets: the icon and the card body. The card
body is configured with `button_action`, the icon with the card-level `tap_action`/`double_tap_action`/
`hold_action`. Bonbon fills both from one source so they cannot drift apart:

- the icon taps exactly like the button, i.e. it copies `button_action.tap_action` (toggle on lights and switches,
  press on `button.*`, more-info on sensors);
- long-pressing the icon opens `more-info` (or, on the area cards, navigates to the area settings, because that is
  the card's own hold action).

Set `tap_action` or `hold_action` in `card_defaults` or in a variant to override one of them; an explicit action
always wins over the derived one. Double-tap stays unset.

**How the layers stack.** Only Bubble Cards inherit `card_defaults` — a variant with another `type` (weather
forecast, Mini Graph, your own custom card) is used exactly as written, so no Bubble options leak into it.
`inherit: false` opts a single variant out, which is what you want for a card that only shares the selector
mechanism:

```yaml
card_variants:
  'sensor.*inverter':
    inherit: false
    type: custom:my-inverter-card
```

**Context filters.** `[view=...]` and `[section=...]` are not entity attributes — they are matched against the view and section a card is rendered in, and are removed from the selector before the entities are looked up. They accept `|` for alternatives (`[view=bonbon_area|bonbon_home]`) and are combined with entity filters in any order (`light.*[section=lights][brightness=*]`). Per-area views also answer to `[view=bonbon_area]`, custom views to the key they were configured under.

The weather forecast card is scoped that way: the default is `weather.*[section=bonbon_weather]`, so a weather entity in any other section renders from the generic `*` variant (a plain state button). Add your own `weather.*` variant if you want forecast cards elsewhere — a new key is appended after the shipped ones and therefore wins everywhere, including the weather section; use `[view=...]` / `[section=...]` if you only want it somewhere else.

**Matching order:** the map in the order you define it, with context filters narrowing a variant down to one view or section. Because the last match wins, put a context-filtered variant *after* the generic one it should override — which is what happens automatically when you add a new key.

**Last match wins.** For every entity the *last* matching variant in that order is used, which means a generic key must come before its label/attribute-specific variants: `light.*` and `binary_sensor.*` first, then `light.*[supported_color_modes*=...]` and `binary_sensor.*[label=graph|graphs]`. Broad fallbacks belong at the end of the map. The catch-all selector `*` is only used when no other variant matched. A variant whose `type` starts with `custom:` is skipped when that custom card is not loaded (only Bubble Card is assumed to be installed; optional cards such as Mini Graph Card must be present for the graph variants to apply), so the next matching variant applies.

A user variant with the same selector key as a shipped one is deep-merged over it (arrays are replaced, not merged), so you can override a single key, e.g. `{ 'light.*': { button_type: slider } }` keeps the rest of the shipped `light.*` variant and everything from `card_defaults`. User variants with a new selector key are appended at the end, where they win over the shipped ones. The full precedence is `card_defaults` < shipped variant < deprecated section option (`show_graphs`, `show_forecast`) < your variant.

**Placeholders** are resolved for every matched entity, recursively through nested objects and arrays:

| Placeholder | Resolves to |
| --- | --- |
| `entity.entity_id` | the entity ID |
| `entity.name` | the entity's Home Assistant display name (composed name, or the `name_*` label composition; legacy `friendly_name` on older HA) |
| `entity.entity_name` | the entity's own name part (the entity name alone, without device/area/floor) |
| `entity.area`, `entity.area_id` | the area name and ID |
| `entity.floor`, `entity.floor_id` | the floor name and ID |
| `entity.device`, `entity.device_id` | the device name and ID |
| `entity.labels` | the entity and device labels |
| `entity.attributes.friendly_name` | the raw legacy `friendly_name` attribute of the current state |
| `entity.attributes.<attribute>` | any attribute of the current state, e.g. `entity.attributes.brightness` (resolves to `null` when the entity does not report it) |
| `area.<attribute>` | the attribute of the area the card is rendered in, e.g. `area.temperature_entity_id`. It is read from the current area, never from the entity. In a view without an area (e.g. `bonbon_home`) it resolves to `undefined`, so the key is dropped |

A value that is exactly one placeholder keeps the type of the resolved value (numbers stay numbers, arrays stay arrays); a placeholder inside a longer string is interpolated as a string. Unresolvable placeholders resolve to `undefined` and the key is dropped from the card, so optional keys like `state_content` never ship an empty value.

**Deprecated: `show_graphs` and `show_forecast`.** Both section options still work and are applied as `[section=...]` variants in the global map (a variant you wrote for that section wins), but they are deprecated and will be removed in v4.0.0. They are no longer part of the shipped defaults — the environment section's graph variants and the weather card's section scoping ship as regular variants.

```yaml
# deprecated
views:
  bonbon_area:
    sections:
      my_sensor_section:
        cards: 'sensor.*'
        show_graphs: true

# equivalent, and the supported way
card_variants:
  'sensor.*[section=my_sensor_section]':
    type: custom:mini-graph-card
    height: 56
    entities:
      - entity: entity.entity_id
        show_line: false
```

The labels `graph`/`graphs`, `forecast`, `forecast_daily` and `forecast_hourly` keep working through the selectors of the shipped variants.

### Classic YAML cards

Use Home Assistant's built-in cards or custom cards you installed:

**Example:**

```yaml
cards:
  - type: weather-forecast
    entity: weather.home
```

You can also mix and match Home Assistant's built-in cards, installed custom cards as well as entity selectors.

### Deprecated: button actions

The `actions` option is deprecated in favour of card variants and will be removed in v4.0.0. It no longer has a default, so an unmodified config does not use it at all; if you still configure it, it keeps working as before: it is applied on top of the generated Bubble card (`icon` maps to `tap_action`, `button` maps to `button_action.tap_action`, and `auto` means toggle for togglable entities and more-info for everything else), while an explicit YAML card in `cards` still wins over it.

To migrate, move the block into `card_variants`. The old config:

```yaml
actions:
  default:
    icon: none
    button: auto
  cover:
    button: toggle
```

becomes the equivalent variant, which also gives you access to every other card option:

```yaml
card_variants:
  'cover.*':
    type: custom:bubble-card
    card_type: cover
    entity: entity.entity_id
    tap_action:
      action: more-info # this is what `icon: none` used to become on non-togglable entities
    button_action:
      tap_action:
        action: toggle # this is what `button: toggle` means for covers
```

### Deprecated: section name prefix

The section option `prefix` (`'area' | 'floor' | 'device' | false`) is deprecated in favour of `name_parts` and
will be removed in v4.0.0. It is mapped automatically to `name_parts` in every section that sets it and has no
`name_parts` of its own (an explicit `name_parts` always wins):

| `prefix` value | mapped to `name_parts` |
| --- | --- |
| `area` | `[area, device, entity]` |
| `floor` | `[floor, area, device, entity]` |
| `device` | `[device, entity]` |
| anything else / `false` | no mapping (ignored, as before — use `name_parts: false` to switch it off) |

Use `name_parts` directly (e.g. `name_parts: entity` for the entity name only) or a `name_*` label on the entity
instead.

### Deprecation notices

While your configuration still uses a deprecated option, the dashboard shows a warning card at the top of the first
view. It names the option's path in your config and the option that replaces it; the same list is logged to the
browser console. Nothing else changes — the option keeps working until it is removed in v4.0.0 — and the card
disappears as soon as your config no longer contains it.

The card can be dismissed with the ✕ in its top right corner. The dismissal is remembered per dashboard for the
running version only, so the notice comes back after the next update instead of on every reload — that is
deliberate, an update is exactly when a stale option is worth another look. It is stored in the browser
(`localStorage`, key `bonbon-deprecation-dismissed:<dashboard path>`), so it has to be dismissed once per browser
and device.

Currently deprecated:

| Option | Replace with |
| --- | --- |
| `actions` | a `card_variants` entry with `tap_action` / `button_action` (see above) |
| `show_graphs` (section option) | two `card_variants` entries, `'sensor.*[section=<key>]'` and `'binary_sensor.*[section=<key>]'`, both `type: custom:mini-graph-card` |
| `show_forecast` (section option) | a `card_variants` entry `'weather.*[section=<key>]'` with `show_forecast: true` and `forecast_type: daily` (`hourly`/`twice_daily` for the other periods); for `daily`/`hourly` the shipped label variants (`forecast_daily`, `forecast_hourly`) win over the section instead. `show_forecast: false` is a no-op — the section only renders a forecast when `cards: weather.*` is set |
| `show_weather_card` | `cards: weather.*` in that section |
| `weather_entity_id` | the entity in `separator_buttons` (minified separator) or `cards` (full card) |
| `show_temperature` / `show_humidity` / `show_co2` | only `false` has an effect: delete the line and drop the entry (`area.temperature_entity_id`, `area.humidity_entity_id`, the CO2 selector) from `inline_buttons` (areas) resp. `cards` (environment). `true` is the shipped default, so the line can simply go |
| `show_floor_lights_toggle` | `separator_combine_lights` with the same value; add `separator_buttons: false` when the old value was `false` |
| `show_area_lights_toggle` | `sub_combine_lights` (areas view) or `separator_combine_lights` (lights section) with the same value; add `sub_buttons: false` resp. `separator_buttons: false` when it was `false` |
| `prefix` (section option) | `name_parts` (e.g. `name_parts: entity`) — `prefix` is mapped automatically (`area` → `[area, device, entity]`, `floor` → `[floor, area, device, entity]`, `device` → `[device, entity]`); removed in v4.0.0 |

The notice states the replacement per config entry and quotes the value you actually set — the option's value is
read, so a `true` and a `false` line get different advice.

### Styling and Colors

Bonbon Strategy offers flexible styling options to customize the appearance of your dashboard.

#### Color Configuration

**Primary Accent Color**

This is the primary color used for `on` states.

```yaml
styles:
  primary_accent_color: '#009ac7'
```

#### Card Background Colors

Configure background colors for light and dark modes:

```yaml
styles:
  card_background_color_light: '#ffffff' # light mode background
  card_background_color_dark: '#222222' # dark mode background
  card_text_color_light: '#111111' # light mode text color
  card_text_color_dark: '#eeeeee' # dark mode text color
```

#### Slider Value Fill

Slider cards show the current value as a **full-height** fill: the filled part is painted in the card body's own
accent colour (so it is exactly the colour you configured), and the remaining part is dimmed slightly so the active
area stands out. Nothing is inset or rounded — the fill follows the card's shape and reaches the edges. While a drag
is in progress nothing changes: the card shows Bubble Card's own fill and value readout, exactly as before.

To change the dimming strength, override the fill's shadow on the card, e.g.
`.is-on .bubble-range-fill { box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.25) !important; }` for a stronger effect.

#### Background Images

Add background images for visual customization:

```yaml
styles:
  background_image_light: '/local/path/to/light-bg.jpg'
  background_image_dark: '/local/path/to/dark-bg.jpg'
```

**Auto-generated Area Colors:**

When `use_bonbon_colors` is `true`, Bonbon Strategy automatically generates distinct colors for each area.
You can override colors for specific areas by adding a label to your area with the format `color_XXXXXX` or `bonbon_color_XXXXXX` where `XXXXXX` is a hex color code.
You can use auto generated colors mixed with manual ones.

```yaml
styles:
  use_bonbon_colors: true
```

## Views and Sections

Bonbon Strategy uses a hierarchy: **Views** contain **Sections**, which contain **Cards**. Views are displayed as tabs at the top of your dashboard, sections organize related entities within a view.

### Built-in Views

#### bonbon_home

The main dashboard view with a fixed layout showing your home overview.

**Built-in sections:**

- `bonbon_weather` - Weather information, minified look by default, see example below on how to display a card (with forecast?) instead
- `bonbon_persons` - Person entities, minified look by default, see example below on how to enable the separator
- `bonbon_favorites` - Entities with the `favorite` label, can be changed and expanded by changing `cards` to include other entities or even things like currently open doors or turned on lights, etc.
- `bonbon_areas` - Area cards for navigation to individual areas. This is a dynamic section, that will be replaced with a section for each floor containing cards for each area on that floor. Areas that are not on a floor will be grouped in a separate section with name and icon from `bonbon_areas`
- `bonbon_robots` - Robot mowers and vacuums. If you have robots dedicated to specific areas, think about disabling this section and adding custom sections to `bonbon_area` instead.
- `bonbon_security` - Just Locks. Because every household works differently and classifies different things as being part of "Security", I didn't include more than that by default, but you can easily extend it with things like `binary_sensor.*contact[device_class=door|window]:not([label=indoors]):hide([state=off])`, just to give you an idea.

**Basic example:**

This will change the default minified look of `bonbon_weather` to a more generic section with a regular Title and a weather card with daily forecast and then enable the "Persons" separator, that's hidden by default, to separate these sections.

```yaml
views:
  bonbon_home:
    max_columns: 1
    sections:
      bonbon_weather:
        name: 'Weather'
        separator_buttons: false
        cards: 'weather.*'
        show_forecast: 'daily' # deprecated, prefer a `card_variants` entry
      bonbon_persons:
        hide_separator: false
```

#### bonbon_area

Automatically created sub-views for each area in your Home Assistant setup. Each area gets its own view with the area's entities.

**Built-in sections:**

- `bonbon_environment` - Temperature, humidity, CO2 sensors
- `bonbon_scenes` - Scenes and scripts
- `bonbon_lights` - Light switches
- `bonbon_switches` - Switches, buttons, selects and so on.
- `bonbon_media` - Media player devices
- `bonbon_climate` - Thermostats and climate entities as well as fans and humidifiers
- `bonbon_covers` - Blinds, shutters and shades
- `bonbon_openings` - Door and window sensors
- `bonbon_valves` - Water systems like valves and water heaters
- `bonbon_miscellaneous` - Everything else

### Section Properties

All sections share common properties. Use these to customize appearance and behavior:

**Visual Properties:**

- **name** - Display name shown in the UI
- **icon** - Icon name (e.g., `mdi:lightbulb`)
- **order** - Order number for sorting (ascending)
- **disabled** - If `true`, section is not displayed

**Layout Properties:**

- **min_columns** - Minimum number of column
- **max_columns** - Maximum number of columns
- **column** - Column assignment for views with `max_columns > 1` (`1..n` or `'auto'`, default mostly `'auto'`)
- **hide_separator** - `true` hides the separator bar above section

### Custom Sections

Add your own sections to any view to organize entities your way. You can also override what's included in built-in sections by changing `cards` for example.

**Basic custom section:**

```yaml
views:
  bonbon_home:
    sections:
      open_doors:
        name: Open doors
        icon: mdi:door-open
        order: 2.1
        cards: binary_sensor.*[device_class=door|garage_door]:hide([state=off])
      low_batteries:
        name: Low batteries
        icon: mdi:battery-low
        order: 2.2
        cards: sensor.*battery:hide([state>10])
```

These particular examples would work well when included in `bonbon_favorites` as well, as they will probably be empty most of the time anyway. Alternatively set `hide_separator` to `true`, but due to the nature of HA dashboards such a section will still take up some space, even when there is no separator and all cards are hidden.

**Area-specific sections:**

When adding custom sections under `bonbon_area`, they automatically show in areas with matching entities and won't show in areas without matching entities. To force entities to match, add `[area_id=area_id]` or `[area_id=*]` to the selector to override the restriction to the current area. This, in turn, will also mean that these will match in any area, so use `area_id: <area_id>` in the section properties to restrict them to a specific area.

When using custom cards, which have an entity which belongs to a different area, you can add `area_id: area_id` or `bonbon_area_id: area_id` to the card options to assign that card to one or more different areas so that it will show up in those areas instead. This will override the auto-detected area from the entity.

For a card with no entity of its own that should appear identically in every area regardless (e.g. a `custom:navbar-card`, or any other purely presentational card), set `area_id: '*'` or `bonbon_area_id: '*'` on the card options — the same wildcard used in selectors above, applied to cards instead.

Example:

```yaml
views:
  bonbon_area:
    sections:
      my_pantry_section:
        name: Pantry Controls
        # manually restrict to kitchen, otherwise some selectors may cause it to show up in other areas as well, if they match there
        # this would be the case for lights and switches in this example
        area_id: kitchen
        # force match even though we are in the kitchen and these belong the pantry
        cards:
          # without manually specifying either wildcard or kitchen, these would never match, as [area_id=kitchen] is implied by default
          - light.*[area=*]
          - switch.*[area=pantry]
          # sensor.pantry_fridge belongs to pantry, so without specifying area_id: kitchen to override it this one would also not match
          - type: custom:my-custom-fridge-card
            entity_id: sensor.pantry_fridge
            area_id: kitchen
```

### Custom Separator Buttons

Add buttons to the separator bar above a custom section using `separator_buttons`:

```yaml
views:
  bonbon_area:
    sections:
      my_server_section:
        name: Server Status
        icon: mdi:server
        separator_buttons:
          - binary_sensor.server*status
        cards:
          - sensor.server_storage
          - sensor.server_cpu
          - switch.server_restart
```

`separator_combine_lights` collapses just the `light.*` entities among those buttons into a single toggle; buttons of
any other domain stay normal buttons next to it:

```yaml
        separator_buttons:
          - light.*
          - switch.server_restart
          - binary_sensor.server*status
        separator_combine_lights: 'when-on'
```

### Custom Views

Create entirely new views, which will be added as tabs:

```yaml
views:
  diagnostics:
    title: Diagnostics
    icon: mdi:bug
    sections:
      desktop_pc:
        name: Desktop PC
        icon: mdi:desktop-classic
        cards:
          - sensor.*cpu*
          - sensor.*memory*
          - sensor.*disk*

      battery_status:
        name: Batteries
        icon: mdi:battery
        cards:
          - sensor.*battery[entity_category=diagnostic]
```

## Advanced Features

Bonbon Strategy provides a consistent visual design through CSS variables that you can use when adding your own cards.
You can use Bubble Cards to keep it consistent, but with `card-mod` you can make basically any card look like a Bonbon card.
Home Assistant default cards will receive some light styling automatically, custom cards will need to be styled manually.

#### Available CSS Variables

All variables are prefixed with the dashboard's `panelUrl`, so two dashboards can never overwrite each other's colors. For the default dashboard (`/lovelace/`) the prefix is `--bonbon-lovelace-`, for a dashboard with the URL path `home` it is `--bonbon-home-`.

If you are attempting this you probably already know what you're doing.
Here are some useful variables you can use to style custom cards with `card-mod` (`<panel>` stands for the dashboard's `panelUrl`):

**Card Styling:**

- `--bonbon-<panel>-box-shadow` - Standard shadow effect used throughout
- `--bonbon-<panel>-border-radius` - Border radius for buttons and card elements

**Colors:**

- `--bonbon-<panel>-card-background` - Card background color
- `--bonbon-<panel>-primary-text-color` - Primary text color
- `--bonbon-<panel>-primary-accent-color` - Default accent color for active states (the resolved `primary_accent_color`)

**Area Colors:**

- `--area-<area_id>-light-color`, `--area-<area_id>-medium-color`, `--area-<area_id>-shade-color` - the color triple of one area, used by the area cards

#### Example Custom Card with Styling

```yaml
views:
  bonbon_area:
    sections:
      my_styled_section:
        name: Styled Cards
        cards:
          - type: custom:my-custom-card
            entity: light.example
            card_mod:
              style:
                ha-card: |
                  border-radius: var(--bonbon-lovelace-border-radius);
                  box-shadow: var(--bonbon-lovelace-box-shadow);
                  background: var(--bonbon-lovelace-card-background);
                  border: none;
```

`card_mod` also accepts an object instead of a string (`style: { 'ha-card': … }`). Such a card_mod block is passed through unchanged; only the string form gets the global Bonbon styles prepended.
