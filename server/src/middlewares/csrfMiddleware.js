import { AppError } from '../utils/appError.js';

export const verifyCsrfHeader = (req, res, next) => {
  // Safe HTTP read methods are exempt from CSRF checks
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const clientAppHeader = req.headers['x-client-app'];
  const requestedWithHeader = req.headers['x-requested-with'];

  if (!clientAppHeader && !requestedWithHeader) {
    return next(
      new AppError(
        'CSRF Protection: Missing required client verification header (X-Client-App or X-Requested-With).',
        403
      )
    );
  }

  next();
};
