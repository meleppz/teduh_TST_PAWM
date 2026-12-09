/**
 * Swagger UI in the colours of the app's Laut theme (src/constants/theme.ts): teal and coral on a
 * pale sea-green page, soft rounded cards, pill buttons. Figtree is the app's body font. The
 * headings of the app use Qanelas Soft, which is licensed and not on this server, so Nunito (round
 * in the same way) stands in. Without internet the browser falls back to its own fonts.
 */
const T = {
  background: '#F1FAFA',
  text: '#0F4C55',
  muted: '#5C7F86',
  primary: '#0F7A88',
  primaryDark: '#0D6672',
  primarySoft: '#DFF4F6',
  coral: '#F46F57',
  coralSoft: '#FFEDE8',
  border: '#E0ECEE',
  surface: '#FFFFFF',
  danger: '#DE2C26',
  shadow: 'rgba(15,76,85,0.09)',
};

/**
 * Newer Swagger UI adds a `dark-mode` class when the visitor's system is dark, which would undo the
 * colours below. The app's Laut theme is a light theme, so the class is taken off again.
 */
export const swaggerLightOnly = `
(function () {
  var root = document.documentElement;
  // Only when the class is there: removing it again would count as a change and loop forever.
  var strip = function () { if (root.classList.contains('dark-mode')) root.classList.remove('dark-mode'); };
  strip();
  new MutationObserver(strip).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
`;

// The @import has to stay the very first rule, or the browser ignores it.
export const swaggerCss = `
@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Nunito:wght@700;800&display=swap');

html { color-scheme: light; }

html { background: ${T.background}; }
body { background: ${T.background}; margin: 0; }
.swagger-ui, .swagger-ui .opblock .opblock-summary-description, .swagger-ui table thead tr td,
.swagger-ui table thead tr th, .swagger-ui .parameter__name, .swagger-ui .tab li, .swagger-ui label,
.swagger-ui .btn, .swagger-ui select, .swagger-ui input, .swagger-ui textarea {
  font-family: 'Figtree', system-ui, sans-serif;
  color: ${T.text};
}
/* Swagger sets plain sans-serif on paragraphs and tables itself, so the text elements are named. */
.swagger-ui p, .swagger-ui li, .swagger-ui td, .swagger-ui th, .swagger-ui table, .swagger-ui h4, .swagger-ui h5,
.swagger-ui .info p, .swagger-ui .info li, .swagger-ui .info table, .swagger-ui .markdown p, .swagger-ui .markdown li,
.swagger-ui .renderedMarkdown p, .swagger-ui .renderedMarkdown li, .swagger-ui .response-col_description,
.swagger-ui .opblock-summary-description, .swagger-ui .model-title, .swagger-ui .opblock-tag small {
  font-family: 'Figtree', system-ui, sans-serif;
}
.swagger-ui .wrapper { max-width: 1060px; padding: 0 20px; }

/* The grey Swagger bar is replaced by the title below. */
.swagger-ui .topbar { display: none; }

/* Title block, with the mascot waving from the corner (served by app.js). */
.swagger-ui .info { margin: 36px 0 20px; position: relative; padding-right: 170px; min-height: 150px; }
.swagger-ui .info::after {
  content: '';
  position: absolute; top: -6px; right: 0; width: 150px; height: 156px;
  background: url('/api/docs/maskot.svg') no-repeat center / contain;
  pointer-events: none;
}
@media (max-width: 640px) {
  .swagger-ui .info { padding-right: 96px; min-height: 100px; }
  .swagger-ui .info::after { width: 84px; height: 88px; }
}
.swagger-ui .info .title, .swagger-ui .info h1, .swagger-ui .info h2, .swagger-ui .info h3 {
  font-family: 'Nunito', 'Figtree', system-ui, sans-serif;
  font-weight: 800;
  color: ${T.text};
}
.swagger-ui .info .title { font-size: 40px; letter-spacing: -0.5px; }
.swagger-ui .info .title small { background: ${T.primary}; border-radius: 999px; padding: 3px 10px; top: -6px; }
.swagger-ui .info .title small pre { color: #F1FAFA; font-family: 'Figtree', sans-serif; font-weight: 600; }
.swagger-ui .info .title small.version-stamp { background: ${T.coral}; }
.swagger-ui .info p, .swagger-ui .info li, .swagger-ui .renderedMarkdown p { color: ${T.text}; font-size: 15px; line-height: 1.6; }
.swagger-ui .info a, .swagger-ui a.nostyle, .swagger-ui .markdown a { color: ${T.primary}; font-weight: 600; }
.swagger-ui .info code, .swagger-ui .markdown code, .swagger-ui .renderedMarkdown code {
  background: ${T.primarySoft}; color: ${T.primaryDark}; border-radius: 8px; padding: 2px 7px; font-weight: 600;
}

/* Server picker and Authorize */
.swagger-ui .scheme-container {
  background: ${T.surface}; border-radius: 20px; box-shadow: 0 8px 22px ${T.shadow};
  padding: 18px 24px; margin: 0 0 28px; border: 1px solid ${T.border};
}
.swagger-ui .servers > label select { border-radius: 12px; border: 1px solid ${T.border}; background: ${T.background}; }
.swagger-ui .btn.authorize {
  color: ${T.primary}; border: 2px solid ${T.primary}; border-radius: 999px; background: transparent;
  font-weight: 700; padding: 6px 18px;
}
.swagger-ui .btn.authorize svg { fill: ${T.primary}; }
.swagger-ui .btn.authorize:hover { background: ${T.primary}; color: #F1FAFA; }
.swagger-ui .btn.authorize:hover svg { fill: #F1FAFA; }
.swagger-ui .authorization__btn svg, .swagger-ui .authorization__btn.locked svg,
.swagger-ui .authorization__btn.unlocked svg, .swagger-ui .opblock .authorization__btn svg { fill: ${T.primary}; }
.swagger-ui .btn.authorize:hover .authorization__btn svg, .swagger-ui .btn.authorize:hover svg { fill: #F1FAFA; }

/* Tag headings */
.swagger-ui .opblock-tag {
  font-family: 'Nunito', 'Figtree', system-ui, sans-serif; font-weight: 800; font-size: 22px;
  color: ${T.text}; border-bottom: 1px solid ${T.border}; padding: 14px 6px;
}
.swagger-ui .opblock-tag:hover { background: ${T.primarySoft}; border-radius: 14px 14px 0 0; }
.swagger-ui .opblock-tag small { color: ${T.muted}; font-weight: 500; }
.swagger-ui .opblock-tag svg { fill: ${T.primary}; }

/* Endpoint cards, coloured by method */
.swagger-ui .opblock {
  border-radius: 20px; border-width: 1px; background: ${T.surface}; margin: 0 0 12px;
  box-shadow: 0 8px 22px ${T.shadow}; overflow: hidden;
}
.swagger-ui .opblock .opblock-summary { padding: 8px 12px; border-bottom: 0; }
.swagger-ui .opblock .opblock-summary-method {
  border-radius: 999px; min-width: 70px; font-weight: 700; font-family: 'Figtree', sans-serif; padding: 7px 0;
}
.swagger-ui .opblock .opblock-summary-path { font-weight: 700; color: ${T.text}; }
.swagger-ui .opblock .opblock-section-header { background: ${T.background}; box-shadow: none; }
.swagger-ui .opblock .opblock-section-header h4 { font-family: 'Nunito', sans-serif; font-weight: 800; color: ${T.text}; }
.swagger-ui .opblock-description-wrapper p, .swagger-ui .opblock-external-docs-wrapper p { color: ${T.text}; }

.swagger-ui .opblock.opblock-get { background: ${T.primarySoft}33; border-color: #4FBCC8; }
.swagger-ui .opblock.opblock-get .opblock-summary-method { background: #1E9CAA; }
.swagger-ui .opblock.opblock-get .opblock-summary { border-color: #4FBCC8; }
.swagger-ui .opblock.opblock-post { background: ${T.primarySoft}55; border-color: ${T.primary}; }
.swagger-ui .opblock.opblock-post .opblock-summary-method { background: ${T.primary}; }
.swagger-ui .opblock.opblock-post .opblock-summary { border-color: ${T.primary}; }
.swagger-ui .opblock.opblock-put { background: ${T.coralSoft}88; border-color: #FF9E8A; }
.swagger-ui .opblock.opblock-put .opblock-summary-method { background: ${T.coral}; }
.swagger-ui .opblock.opblock-put .opblock-summary { border-color: #FF9E8A; }
.swagger-ui .opblock.opblock-patch { background: ${T.coralSoft}88; border-color: #FF9E8A; }
.swagger-ui .opblock.opblock-patch .opblock-summary-method { background: #E55A42; }
.swagger-ui .opblock.opblock-delete { background: #FDECEB88; border-color: ${T.danger}; }
.swagger-ui .opblock.opblock-delete .opblock-summary-method { background: ${T.danger}; }
.swagger-ui .opblock.opblock-delete .opblock-summary { border-color: ${T.danger}; }

/* Buttons */
.swagger-ui .btn { border-radius: 999px; font-weight: 700; box-shadow: none; }
.swagger-ui .btn.execute { background: ${T.primary}; border-color: ${T.primary}; color: #F1FAFA; padding: 9px 22px; }
.swagger-ui .btn.execute:hover { background: ${T.primaryDark}; }
.swagger-ui .btn.cancel { color: ${T.danger}; border-color: ${T.danger}; }
.swagger-ui .btn.try-out__btn { color: ${T.primary}; border-color: ${T.primary}; }
.swagger-ui .btn.try-out__btn.cancel { color: ${T.danger}; border-color: ${T.danger}; }
.swagger-ui .btn-clear { color: ${T.muted}; }
.swagger-ui .btn.btn-clear { border-radius: 999px; }
.swagger-ui .copy-to-clipboard { background: ${T.primarySoft}; border-radius: 10px; }

/* Fields */
.swagger-ui input[type=text], .swagger-ui input[type=password], .swagger-ui input[type=search],
.swagger-ui input[type=email], .swagger-ui textarea, .swagger-ui select {
  border: 1px solid ${T.border}; border-radius: 12px; background: ${T.surface}; box-shadow: none;
}
.swagger-ui input:focus, .swagger-ui textarea:focus, .swagger-ui select:focus {
  outline: none; border-color: ${T.primary}; box-shadow: 0 0 0 3px ${T.primarySoft};
}
.swagger-ui .parameter__name { font-weight: 700; }
.swagger-ui .parameter__name.required span { color: ${T.coral}; }
.swagger-ui .parameter__name.required::after { color: ${T.coral}; }
.swagger-ui .parameter__type, .swagger-ui .parameter__in, .swagger-ui table.parameters td .prop-format {
  color: ${T.muted};
}
.swagger-ui table thead tr th, .swagger-ui table thead tr td { border-bottom: 1px solid ${T.border}; color: ${T.muted}; }
.swagger-ui .responses-inner h4, .swagger-ui .responses-inner h5 { color: ${T.text}; }
.swagger-ui .response-col_status { font-weight: 700; }
.swagger-ui .opblock-section-header .tab-header .tab-item.active h4 span::after { background: ${T.primary}; }
.swagger-ui .tab li { color: ${T.muted}; }
.swagger-ui .tab li.active { color: ${T.text}; }

/* Code */
.swagger-ui .highlight-code > .microlight, .swagger-ui .microlight, .swagger-ui .example pre {
  background: ${T.text} !important; color: #DFF4F6 !important; border-radius: 14px; font-size: 13px;
}
.swagger-ui .microlight span { color: inherit !important; }

/* Schemas */
.swagger-ui section.models {
  border: 1px solid ${T.border}; border-radius: 20px; background: ${T.surface}; box-shadow: 0 8px 22px ${T.shadow};
}
.swagger-ui section.models.is-open h4 { border-bottom: 1px solid ${T.border}; }
.swagger-ui section.models h4 { font-family: 'Nunito', sans-serif; font-weight: 800; color: ${T.text}; }
.swagger-ui .model-box { border-radius: 14px; }
.swagger-ui .model-title { font-family: 'Nunito', sans-serif; font-weight: 800; color: ${T.text}; }
.swagger-ui .model { color: ${T.text}; }
.swagger-ui .prop-type { color: ${T.primary}; }

/* Modal (Authorize dialog) */
.swagger-ui .dialog-ux .modal-ux { border-radius: 24px; border: 0; box-shadow: 0 24px 60px rgba(15,76,85,0.25); }
.swagger-ui .dialog-ux .modal-ux-header { border-bottom: 1px solid ${T.border}; }
.swagger-ui .dialog-ux .modal-ux-header h3 { font-family: 'Nunito', sans-serif; font-weight: 800; }

.swagger-ui .loading-container .loading::after { color: ${T.primary}; }
`;
