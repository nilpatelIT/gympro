// Copies allowed fields from body onto a mongoose doc.
// An empty string clears the field (so optional fields can be removed).
const applyFields = (doc, body, fields) => {
  fields.forEach((f) => {
    if (body[f] !== undefined) doc.set(f, body[f] === "" ? undefined : body[f]);
  });
};

const MOBILE_RE = /^\d{10}$/;

module.exports = { applyFields, MOBILE_RE };
