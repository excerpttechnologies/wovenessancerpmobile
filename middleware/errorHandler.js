// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error('[error]', err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({ error: 'Internal server error. Please try again.' });
}

module.exports = errorHandler;
