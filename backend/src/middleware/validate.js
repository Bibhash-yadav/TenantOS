// validate(zodSchema) -> parses req.body, replaces it with the parsed (stripped) value
module.exports = (schema) => (req, _res, next) => {
  try { req.body = schema.parse(req.body); next(); } catch (e) { next(e); }
};
