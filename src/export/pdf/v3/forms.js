/**
 * @file export/pdf/v3/forms.js
 * Fillable form fields (AcroForm) of the PDF reports, page "Approval and
 * statement". One place for the three interventions into
 * jsPDF internals the fields need; everything else uses the public AcroForm
 * API of jsPDF.
 *
 * Why the interventions are needed (jsPDF 4.2.x):
 *  1. Tooltips: jsPDF has no property for /TU (the text a viewer shows on
 *     hover and reads to assistive technology). The field's key/value list
 *     for the PDF stream is extended by /TU.
 *  2. Form base: without /DA (default appearance) and /DR (default resources)
 *     in the AcroForm dictionary, viewers that regenerate the appearance
 *     (pdf.js, MuPDF, Preview) pick an arbitrary font or none; typed umlauts
 *     then fail. /DA names the report font (Helvetica, WinAnsi), /DR declares
 *     it, /NeedAppearances asks the viewer to draw the field values itself.
 *  3. Field objects with active compression: jsPDF writes the field and form
 *     dictionaries through putStream; with `compress: true` it then appends an
 *     empty Flate stream to objects that have no data, which several viewers
 *     reject as a broken field. Objects without data are written as plain
 *     dictionaries (no filter); content streams stay compressed.
 *
 * A test fails when a jsPDF update changes
 * one of these internals (missing hook, different output), so the next
 * update cannot silently break the fields.
 *
 * Determinism: field objects carry no time or random value; field order and
 * names are fixed by the caller, so double builds stay byte-identical.
 */

const MM_TO_PT = 72 / 25.4;

/** Key/value list hook of a jsPDF AcroForm field (internal, see header 1). */
function withTooltip(doc, field, tooltip) {
  const text = String(tooltip ?? '').trim();
  if (!text) return field;
  const escape = doc.internal.pdfEscape;
  const original = field.getKeyValueListForStream.bind(field);
  field.getKeyValueListForStream = function keyValueListWithTooltip() {
    const list = original();
    list.push({ key: 'TU', value: `(${escape(text)})` });
    return list;
  };
  return field;
}

/**
 * Form base once per document (internals 2 and 3 of the header). Call after
 * the first field was added (jsPDF creates the AcroForm root lazily).
 */
function ensureFormBase(doc) {
  if (doc.__v2FormBase) return;
  const plugin = doc.internal.acroformPlugin;
  if (!plugin || !plugin.acroFormDictionaryRoot) {
    throw new Error('report-v2-forms: jsPDF AcroForm root missing');
  }
  const root = plugin.acroFormDictionaryRoot;
  const fontId = doc.internal.getFont('helvetica', 'normal').id;
  root.DA = `/${fontId} 0 Tf 0 g`;
  const rootList = root.getKeyValueListForStream.bind(root);
  root.getKeyValueListForStream = () => {
    const list = rootList();
    list.push({
      key: 'DR',
      value: `<< /Font << /${fontId} << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> >> >>`,
    });
    list.push({ key: 'NeedAppearances', value: 'true' });
    return list;
  };
  const putStream = doc.internal.putStream;
  doc.internal.putStream = (options = {}) =>
    putStream(options && !options.data ? { ...options, filters: [] } : options);
  doc.__v2FormBase = true;
}

function registry(doc) {
  if (!doc.__v2Fields) doc.__v2Fields = [];
  return doc.__v2Fields;
}

/**
 * Single-line or multi-line text field. `rect` in mm [x, y, w, h] (top-left).
 * The drawn lines underneath stay visible, so an empty field prints cleanly.
 */
export function addTextField(
  doc,
  { name, rect, tooltip, multiline = false, maxLength = 0, fontSize = 9 },
) {
  const field = new doc.AcroForm.TextField();
  field.fieldName = name;
  field.Rect = rect;
  field.fontName = 'helvetica';
  field.fontStyle = 'normal';
  field.fontSize = fontSize;
  field.textColor = '#1b1e24';
  field.value = '';
  if (multiline) field.multiline = true;
  if (maxLength) field.maxLength = maxLength;
  withTooltip(doc, field, tooltip);
  doc.addField(field);
  ensureFormBase(doc);
  registry(doc).push({
    name,
    type: 'text',
    multiline,
    page: doc.getCurrentPageInfo().pageNumber,
    rect: rect.slice(),
    tooltip: String(tooltip ?? ''),
  });
  return field;
}

/**
 * Mutually exclusive choice (radio group) drawn as boxes. Each option has an
 * export value and a rect in mm; the boxes are drawn by the caller.
 */
export function addChoiceGroup(doc, { name, tooltip, options }) {
  const group = new doc.AcroForm.RadioButton();
  group.fieldName = name;
  withTooltip(doc, group, tooltip);
  doc.addField(group);
  ensureFormBase(doc);
  options.forEach((option) => {
    const kid = group.createOption(option.value);
    kid.Rect = option.rect;
    withTooltip(doc, kid, option.tooltip || tooltip);
  });
  group.setAppearance(doc.AcroForm.Appearance.RadioButton.Cross);
  registry(doc).push({
    name,
    type: 'choice',
    page: doc.getCurrentPageInfo().pageNumber,
    options: options.map((option) => ({ value: option.value, rect: option.rect.slice() })),
    tooltip: String(tooltip ?? ''),
  });
  return group;
}

/** Fields registered on this document (protocol and gate). */
export function readFormFields(doc) {
  return (doc.__v2Fields || []).map((field) => ({ ...field }));
}

export const __FORMS_TEST__ = Object.freeze({ withTooltip, ensureFormBase, MM_TO_PT });
