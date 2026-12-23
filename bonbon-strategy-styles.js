export function createStylesApi(panelUrl, config) {
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const css = (strings, ...values) => strings.reduce((acc, str, i) => acc + str + (values[i] ?? ''), '');
  const isDark = () => {
    return metaScheme?.getAttribute('content') === 'dark';
  };
  const observeDarkMode = (callback) => {
    callback = typeof callback == 'function' ? callback : () => {};
    const observer = new MutationObserver(() => {
      callback(isDark());
    });
    if (metaScheme) {
      observer.observe(metaScheme, { attributes: true });
    }
    callback(isDark());
  };
  const cssVariable = (suffix) => `--bonbon-${panelUrl}-${suffix}`;
  const cssValue = (suffix) => `var(${cssVariable(suffix)})`;

  // Selector parts shared by several rules in `bubbleGlobal`.
  const containers = [
    '.bubble-sub-buttons-container .bubble-sub-button',
    '.bubble-button-container:not(.bubble-buttons-container)',
    '.bubble-select-container',
    '.bubble-climate-container',
    '.bubble-cover-container',
    '.bubble-media-player-container',
  ];
  const backgrounds = [
    '.bubble-select-container',
    '.bubble-climate-container',
    '.bubble-cover-container',
    '.bubble-media-player-container',
    '.bubble-button-background',
  ];
  // One selector list, optionally one pseudo-element per part.
  const group = (parts, suffix = '') => parts.map((part) => part + suffix).join(',\n          ');
  // Renders only the first sub-button that carries the active marker; the inactive ones and every later
  // active sibling are hidden. `scope` is the container prefix, `active` the marker class or attribute filter.
  const hideInactive = (scope, active) => css`
    ${scope} .bubble-sub-button:not(${active}),
    ${scope} .bubble-sub-button${active} ~ .bubble-sub-button${active} {
      display: none !important;
    }
  `;

  const getVariables = () => ({
    global: {
      [cssVariable('row-gap')]: '24px',
    },
    light: {
      [cssVariable('background-image')]: config?.styles?.background_image_light
        ? 'top / cover no-repeat fixed url("' + config?.styles?.background_image_light + '")'
        : 'none',
      [cssVariable('primary-text-color')]: config?.styles?.card_text_color_light || '#222',
      [cssVariable('card-background')]: config?.styles?.card_background_color_light || '#fff',
      [cssVariable('hover-overlay-background')]: 'rgba(0,0,0,0.02)',
      [cssVariable('sub-button-shadow-opacity')]: '0.05',
      [cssVariable('icon-color-off')]: cssValue('primary-text-color'),
      [cssVariable('icon-background-off')]: 'rgba(0,0,0,0.03)',
      [cssVariable('icon-color-on')]: '#fff',
      [cssVariable('icon-background-on')]: 'rgba(0,0,0,0.03)',
      [cssVariable('border-radius')]: '12px',
      [cssVariable('box-shadow')]: `0 2px 6px rgba(0, 0, 0, 0.05),
        inset 0 0.5px 0 0 rgba(255, 255, 255, 0.2),
        inset 0 -0.5px 0 0 rgba(0, 0, 0, 0.10)`,
      [cssVariable('primary-accent-color')]: config?.styles?.primary_accent_color_light,
    },
    dark: {
      [cssVariable('background-image')]: config?.styles?.background_image_dark
        ? 'top / cover no-repeat fixed url("' + config?.styles?.background_image_dark + '")'
        : 'none',
      [cssVariable('primary-text-color')]: config?.styles?.card_text_color_dark || '#ddd',
      [cssVariable('card-background')]: config?.styles?.card_background_color_dark || '#222',
      [cssVariable('hover-overlay-background')]: 'rgba(255,255,255,0.02)',
      [cssVariable('sub-button-shadow-opacity')]: '0.2',
      [cssVariable('icon-color-off')]: cssValue('primary-text-color'),
      [cssVariable('icon-background-off')]: 'rgba(0,0,0,0.1)',
      [cssVariable('icon-color-on')]: '#fff',
      [cssVariable('icon-background-on')]: 'rgba(0,0,0,0.1)',
      [cssVariable('border-radius')]: '12px',
      [cssVariable('box-shadow')]: `0 2px 6px rgba(0, 0, 0, 0.2),
        inset 0 0.5px 0 0 rgba(255, 255, 255, 0.01),
        inset 0 -0.5px 0 0 rgba(0, 0, 0, 0.8)`,
      [cssVariable('primary-accent-color')]: config?.styles?.primary_accent_color_dark,
    },
  });

  const getStyles = () => {
    const shadowOverlay = css`
      border-radius: ${cssValue('border-radius')};
      pointer-events: none;
      display: block;
      content: '';
      inset: 0;
      position: absolute;
      box-shadow: ${cssValue('box-shadow')};
    `;
    const haCardBase = css`
      :host * {
        transition: none !important;
      }
      ha-card {
        overflow: visible !important;
        border: none !important;
      }
      ha-card:after {
        ${shadowOverlay}
      }
      ha-card:before {
        pointer-events: none;
        content: '';
        display: block;
        inset: 0;
        position: absolute;
        border-radius: ${cssValue('border-radius')};
        background: ${cssValue('hover-overlay-background')};
        opacity: 0;
      }
      ha-card:hover:before {
        opacity: 1;
      }
    `;
    const globalStyles = css`
      *,
      *:before,
      *:after,
      :host {
        --row-gap: ${cssValue('row-gap')};
        --ha-view-sections-row-gap: ${cssValue('row-gap')};
        --primary-text-color: ${cssValue('primary-text-color')};
        --bubble-line-background-color: rgba(0, 0, 0, 0.05);
        --ha-card-background: ${cssValue('card-background')};
        --card-background-color: ${cssValue('card-background')};
        --bubble-main-background-color: ${cssValue('card-background')};
        --bubble-media-player-main-background-color: ${cssValue('card-background')};
        --bubble-cover-main-background-color: ${cssValue('card-background')};
        --bubble-calendar-main-background-color: ${cssValue('card-background')};
        --bubble-border-radius: ${cssValue('border-radius')};
        --bubble-icon-border-radius: 8px;
        --bubble-sub-button-border-radius: 8px;
        --bubble-media-player-buttons-border-radius: 8px;
        --bubble-cover-buttons-border-radius: 8px;
        --bubble-button-border-radius: ${cssValue('border-radius')};
        --bubble-default-color: ${cssValue('primary-accent-color')};
        --bubble-state-climate-fan-only-color: ${cssValue('primary-accent-color')};
        --bubble-state-climate-dry-color: ${cssValue('primary-accent-color')};
        --bubble-state-climate-cool-color: ${cssValue('primary-accent-color')};
        --bubble-state-climate-heat-color: ${cssValue('primary-accent-color')};
        --bubble-state-climate-auto-color: ${cssValue('primary-accent-color')};
        --bubble-sub-button-outline: transparent;
      }
    `;
    const bubbleAreaBase = css`
      .fixed-top .bubble-sub-button-container {
        margin-top: 8px;
      }
      .bubble-button {
        background: var(--area-light-color);
        overflow: hidden;
      }
      .bubble-button-background {
        opacity: 1 !important;
        background: var(--area-light-color) !important;
      }
      .bubble-main-icon-container {
        background: transparent;
        margin: 0;
        position: absolute;
        top: 50%;
        left: -4px;
        transform: translateY(-50%);
        overflow: visible;
      }
      .bubble-main-icon-container:before {
        display: block;
        width: 1000%;
        height: 1000%;
        content: '';
        background: var(--area-medium-color);
        position: absolute;
        top: 50%;
        right: -4px;
        transform: translateY(-50%);
        border-radius: 50%;
      }
      .bubble-container:hover .bubble-button-background {
        background: var(--area-medium-color) !important;
      }
      .bubble-container:hover .bubble-main-icon-container:before {
        background: var(--area-shade-color) !important;
      }
      .bubble-name-container {
        margin-left: 62px !important;
      }
      .bubble-name {
        font-size: 15px;
        padding-top: 3px;
      }
      .bubble-sub-button-bottom-container,
      .bubble-sub-button-bottom-container * {
        pointer-events: none !important;
      }
      .bubble-sub-button-bottom-container .bubble-sub-button:first-child {
        margin-left: 42px !important;
      }
      .bubble-sub-button-bottom-container .bubble-sub-button {
        padding-right: 0;
      }
      .bubble-sub-button-bottom-container .icon-with-state {
        margin-right: 2px;
      }
      .bubble-sub-button-group {
        gap: 0;
      }
    `;
    const separatorLightsSubButtonBase = css`
      .bubble-sub-button-container [data-group-id='g_main_0'] {
        order: 1;
      }
      [data-group-id='g_main_0'] .bubble-sub-button {
        background-color: ${cssValue('card-background')};
        box-shadow: 0 2px 6px rgba(0, 0, 0, ${cssValue('sub-button-shadow-opacity')});
      }
    `;
    // The combined-light sub-button group is emitted first (g_main_0); separator buttons of other domains live in
    // a following group. A flex `order` moves the light group visually to the right end, while every lights rule
    // below still scopes to g_main_0 (also in :has()).
    // Hover rule shared by `bubbleAreaSubButtonDefault` and `bubbleAreaSubButtonAlways`; like every area sub-button
    // rule it targets the combined-light group `g_main_0` only, so sub-buttons of other domains keep their own look.
    const areaSubButtonHover = css`
      .bubble-container:hover .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] .bubble-sub-button,
      .bubble-container:hover
        .bubble-sub-button-container.fixed-top:not(:has([data-group-id='g_main_0'] .background-on))
        [data-group-id='g_main_0']
        .bubble-sub-button {
        background: var(--area-shade-color) !important;
      }
    `;
    // Same visual right-hand placement for combined lights in area-card sub-buttons: the group is still g_main_0 in
    // the DOM, the flex order moves it past the other domain group.
    const areaLightSubButtonOrder = css`
      .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] {
        order: 1;
      }
    `;
    const styles = {
      cardmodGlobal: globalStyles,
      bubbleGlobal:
        globalStyles +
        css`
          *,
          *:before,
          *:after {
            transition: none !important;
          }
          .bubble-sub-button-name-container {
            white-space: nowrap !important;
          }
          .is-off .bubble-main-icon {
            opacity: 1;
          }
          .bubble-dropdown-arrow,
          .bubble-icon-container {
            --icon-primary-color: ${cssValue('icon-color-off')};
            background-color: ${cssValue('icon-background-off')};
          }
          .bubble-dropdown-arrow[style*='rotate(180deg)'] {
            --icon-primary-color: ${cssValue('icon-color-off')} !important;
            background-color: ${cssValue('icon-background-off')} !important;
          }
          ha-ripple {
            display: none !important;
          }
          ${group(backgrounds)} {
            background-color: ${cssValue('card-background')} !important;
            opacity: 1 !important;
          }
          ha-card {
            position: relative;
          }
          ha-card.footer-mode .bubble-container::before {
            display: none;
          }
          .bubble-main-icon-container {
            cursor: pointer;
          }
          .bubble-container,
          .bubble-button-container {
            overflow: visible;
          }
          ${group(containers)} {
            border-radius: var(--bubble-button-border-radius);
          }
          ${group(containers, ':after')} {
            ${shadowOverlay}
          }
          /* A slider button puts .bubble-button-slider-container on the SAME element that carries the overlay
             above (Bubble adds it next to bubble-button-card-container), so the clip-path that rounds the
             range fill also cuts the outer half of the panel shadow away - the card then reads flat next to its
             neighbours. The clip has to stay (it is what trims the fill's spread shadow to the card), so the
             overlay is painted one level up on ha-card for those cards as well. Measured on the running
             dashboard: without this rule the pixels right of the bottom edge go from a 207-211 gradient to a
             flat 215, with it they match a normal card exactly. */
          ha-card:has(.bubble-button-slider-container)::after {
            ${shadowOverlay}
          }
          ${group(containers, ':hover:after')} {
            background: ${cssValue('hover-overlay-background')};
          }
          mwc-list-item[selected],
          .is-on .bubble-name-container {
            --icon-primary-color: #fff;
            color: #fff !important;
          }
          mwc-list-item:not([selected]) {
            --icon-primary-color: ${cssValue('primary-text-color')};
          }
          .is-on .bubble-icon-container {
            --icon-primary-color: ${cssValue('icon-color-on')};
            background-color: ${cssValue('icon-background-on')};
          }
          .bubble-climate .bubble-sub-button.background-off,
          .bubble-climate .bubble-temperature-container {
            background: ${cssValue('icon-background-off')};
          }
          .is-on .bubble-climate .bubble-temperature-container {
            color: #fff;
            --icon-primary-color: #fff;
          }
          .bubble-cover-button,
          .bubble-media-button {
            background: ${cssValue('icon-background-off')};
            --icon-primary-color: ${cssValue('primary-text-color')};
          }
          .is-on .bubble-cover-button,
          .is-on .bubble-media-button,
          .is-on .bubble-climate {
            --icon-primary-color: #fff;
          }
          .is-on .bubble-button-background,
          .is-on .bubble-background {
            background-color: ${cssValue('primary-accent-color')} !important;
            filter: none !important;
            opacity: 1 !important;
          }
          /* Slider cards: Bubble paints the range fill proportionally, but the card body already carries the
             full accent above it, so the value is unreadable once the finger is gone. At rest the fill becomes a
             hairline that floats 2px above the bottom edge and keeps 2px off both side edges (the caps below cut
             its ends - the fill's own left edge always sits outside the card). While the card is being dragged
             the fill stays exactly what Bubble renders. */
          .bubble-button-slider-container {
            clip-path: inset(0 round var(--bubble-button-border-radius, var(--bubble-border-radius, 12px)));
          }
          /* Value fill: full height and edge to edge again. The filled part is painted in the body's own accent
             (so it is invisible against the "on" body and simply IS the correct colour), and the empty remainder
             is dimmed by the fill's own spread shadow, which is drawn outside its box and clipped by the card.
             Nothing is inset, nothing is rounded. */
          .bubble-button-slider-container:not(.is-dragging) .bubble-range-fill[class] {
            top: 0 !important;
            bottom: 0 !important;
            height: 100% !important;
            border-radius: 0 !important;
            opacity: 1 !important;
            z-index: 1 !important;
            background-color: ${cssValue('primary-accent-color')} !important;
            pointer-events: none !important;
          }
          .is-on .bubble-button-slider-container:not(.is-dragging) .bubble-range-fill[class] {
            box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.16);
          }
          /* the fill sits above the card body, so the layers that carry icon, name, state and sub-buttons have
             to be lifted above it. They cannot be lifted on the wrapper's children: the content and buttons
             containers use display: contents, and z-index does nothing on a box-less element - that is why the
             content stayed hidden behind the fill. (Never put backticks in these comments: the whole fragment is
             a template literal.) */
          .bubble-button-slider-container .bubble-name-container,
          .bubble-button-slider-container .bubble-icon-container,
          .bubble-button-slider-container .bubble-sub-button-container {
            position: relative;
            z-index: 2 !important;
          }
          /* The value readout keeps the surface text colour and sits at the trailing edge, while the fill
             grows underneath it. Bubble exposes the fill position only as an inline transform, so the
             strategy sets the attribute once the fill edge passes the readout (trackSliderValueContrast). */
          .bubble-button-slider-container .bubble-range-value[data-bonbon-value-on-fill] {
            color: #fff !important;
          }
          .bubble-dropdown-inner-border {
            display: none !important;
          }
          ha-dropdown-item {
            --wa-color-text-normal: ${cssValue('primary-text-color')};
            --primary-text-color: ${cssValue('primary-text-color')};
            --icon-primary-color: ${cssValue('primary-text-color')};
          }
          ha-dropdown-item[selected] {
            --primary-text-color: #fff;
            --icon-primary-color: #fff;
          }
          .bubble-separator .bubble-sub-button-container {
            right: 0;
          }
          .bubble-separator .bubble-sub-button {
            border-radius: 10px;
          }
        `,
      bubbleButtonNonBinary: css`
        .is-on .bubble-name-container[class] {
          color: var(--primary-text-color) !important;
        }
        .is-on .bubble-icon-container[class] {
          --icon-primary-color: ${cssValue('primary-text-color')};
          background-color: ${cssValue('icon-background-off')};
        }
        .is-on .bubble-button-background[class] {
          background-color: ${cssValue('card-background')} !important;
        }
      `,
      bubbleSeparatorSubButtonBase: css`
        .bubble-sub-button[class*='background'] {
          background-color: var(--ha-card-background, var(--card-background-color, #fff));
          box-shadow: 0 2px 6px rgba(0, 0, 0, ${cssValue('sub-button-shadow-opacity')});
        }
        .bubble-sub-button.background-on[class] {
          color: #fff;
          background-color: var(--bubble-default-color);
        }
      `,
      bubbleSeparatorLightsSubButtonAlways:
        separatorLightsSubButtonBase +
        css`
          .bubble-sub-button-container:has([data-group-id='g_main_0'] .background-on)
            [data-group-id='g_main_0']
            .bubble-sub-button {
            color: #fff;
            background-color: var(--bubble-default-color);
          }
          ${hideInactive(
            `.bubble-sub-button-container:has([data-group-id='g_main_0'] .background-on)
              [data-group-id='g_main_0']`,
            `[data-tap-action*='light.turn_off']`,
          )}
          ${hideInactive(
            `.bubble-sub-button-container:not(:has([data-group-id='g_main_0'] .background-on))
              [data-group-id='g_main_0']`,
            `[data-tap-action*='light.turn_on']`,
          )}
        `,
      bubbleSeparatorLightsSubButtonDefault:
        separatorLightsSubButtonBase +
        css`
          [data-group-id='g_main_0'] .background-on {
            color: #fff;
            background-color: var(--bubble-default-color);
          }
          ${hideInactive(`.bubble-sub-button-container [data-group-id='g_main_0']`, `.background-on`)}
        `,
      bubbleAreaBase,
      bubbleAreaSubButtonDefault: css`
        ${areaLightSubButtonOrder}
        .bubble-sub-button-container.fixed-top:has([data-group-id='g_main_0'] .background-on)
          [data-group-id='g_main_0']
          .bubble-sub-button {
          color: var(--primary-text-color) !important;
        }
        .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] .bubble-sub-button {
          background: var(--area-medium-color) !important;
        }
        ${areaSubButtonHover}
        .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] .background-on {
          background: var(--area-medium-color) !important;
        }
        .bubble-container:hover .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] .background-on {
          background: var(--area-shade-color) !important;
        }
        ${hideInactive(`.bubble-sub-button-container.fixed-top [data-group-id='g_main_0']`, '.background-on')}
      `,
      bubbleAreaSubButtonAlways: css`
        ${areaLightSubButtonOrder}
        .bubble-sub-button-container.fixed-top [data-group-id='g_main_0'] .bubble-sub-button,
        .bubble-sub-button-container.fixed-top:not(:has([data-group-id='g_main_0'] .background-on))
          [data-group-id='g_main_0']
          .bubble-sub-button {
          background: var(--area-medium-color) !important;
        }
        ${areaSubButtonHover}
        .bubble-sub-button-container.fixed-top:has([data-group-id='g_main_0'] .background-on)
          [data-group-id='g_main_0']
          .bubble-sub-button,
        .bubble-container:hover
          .bubble-sub-button-container.fixed-top:has([data-group-id='g_main_0'] .background-on)
          [data-group-id='g_main_0']
          .bubble-sub-button {
          background: var(--bubble-default-color) !important;
          color: #fff !important;
        }
        ${hideInactive(
          `.bubble-sub-button-container.fixed-top:has([data-group-id='g_main_0'] .background-on)
            [data-group-id='g_main_0']`,
          `[data-tap-action*='light.turn_off']`,
        )}
        ${hideInactive(
          `.bubble-sub-button-container.fixed-top:not(:has([data-group-id='g_main_0'] .background-on))
            [data-group-id='g_main_0']`,
          `[data-tap-action*='light.turn_on']`,
        )}
      `,
      graphCard: css`
        ${haCardBase}
        :host {
          min-height: 56px;
          -webkit-tap-highlight-color: transparent !important;
        }
        ha-card {
          padding: 0 !important;
        }
        ha-spinner {
          display: none !important;
        }
        .header {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          padding: 0 !important;
          height: 100% !important;
          justify-content: start !important;
          align-items: center !important;
          width: 100% !important;
          z-index: 1;
        }
        .icon {
          color: var(--primary-text-color) !important;
          border-radius: var(
            --bubble-button-icon-border-radius,
            var(--bubble-icon-border-radius, ${cssValue('border-radius')})
          ) !important;
          background-color: ${cssValue('icon-background-off')};
          padding: 9px !important;
          top: 7px;
          left: 8px;
          position: absolute;
        }
        .name {
          padding: 0 !important;
          position: absolute !important;
          bottom: 50% !important;
          left: 60px !important;
          width: calc(100% - 60px - 8px);
        }
        .states {
          padding: 0 !important;
          position: absolute !important;
          top: 50% !important;
          left: 60px !important;
          width: calc(100% - 60px - 8px);
        }
        .name .ellipsis,
        .state span {
          display: block;
          font-size: 13px !important;
          font-weight: 600 !important;
          line-height: 18px !important;
          margin-top: 0 !important;
          margin-bottom: 0 !important;
          opacity: 1 !important;
          min-height: 0 !important;
          max-height: none !important;
        }
        .state span {
          font-size: 12px !important;
          font-weight: normal !important;
          opacity: 0.85 !important;
        }
        .graph {
          overflow: hidden;
          pointer-events: none !important;
          opacity: 1 !important;
          border-bottom-left-radius: var(--bubble-button-border-radius);
          border-bottom-right-radius: var(--bubble-button-border-radius);
          z-index: 2;
          container-type: inline-size;
        }
        @supports (width: 1cqw) {
          .graph__container {
            height: 56px !important;
            width: 500px !important;
            transform-origin: left;
            transform: scaleX(calc(100cqw / 500px));
          }
        }
      `,
      haCardBase,
    };
    return styles;
  };

  return {
    css,
    observeDarkMode,
    cssVariable,
    cssValue,
    getVariables,
    getStyles,
  };
}
