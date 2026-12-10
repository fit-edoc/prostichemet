const authService = require('../services/authService');
const { successResponse, errorResponse } = require('../utils/response');
const { z } = require('zod');

const googleLoginSchema = z.object({
  idToken: z.string().optional(),
  email: z.string().email().optional(),
  name: z.string().optional(),
  avatarUrl: z.string().optional().nullable(),
  googleId: z.string().optional(),
}).refine(data => data.idToken || data.email, {
  message: 'Either idToken or email is required',
});

const loginWithGoogle = async (req, res, next) => {
  try {
    const result = await authService.loginWithGoogle(req.body);
    return successResponse(res, result, 200);
  } catch (error) {
    if (error.code === 'INVALID_GOOGLE_TOKEN') {
      return errorResponse(res, error.code, error.message, 401);
    }
    if (error.code === 'AUTH_CONFIGURATION_UNAVAILABLE') {
      return errorResponse(res, error.code, error.message, 503);
    }
    // Drizzle wraps driver errors in cause. Log codes only to avoid query parameters and user data.
    console.error('Google sign-in backend failure:', error.cause?.code || error.code || error.name);
    return errorResponse(res, 'AUTH_BACKEND_UNAVAILABLE', 'Sign-in is temporarily unavailable. Please try again later.', 503);
  }
};

const getMe = async (req, res, next) => {
  try {
    const context = await authService.getCurrentContext(req.user.id, req.workspaceId);
    return successResponse(res, context, 200);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  loginWithGoogle,
  getMe,
  googleLoginSchema,
};
