let runtimeConfig = {};

export const setAuthConfig = (config = {}) => {
  runtimeConfig = {
    mongoUri: config.mongoUri || process.env.MONGO_URI,
    redisUrl: config.redisUrl || process.env.REDIS_URL,
    jwtSecret: config.jwtSecret || process.env.JWT_SECRET,
    accessTokenTtl: config.accessTokenTtl || "15m",
    refreshTokenTtlDays: config.refreshTokenTtlDays || 7,
    clientUrl: config.clientUrl || process.env.CLIENT_URL,
    backendUrl: config.backendUrl || process.env.BACKEND_URL,
    isProd: config.isProd ?? process.env.NODE_ENV === "production",
    // Optional custom email sender (lets consumers swap Brevo for Resend/SES/Nodemailer)
    sendEmail: config.sendEmail || null,
    oauth: config.oauth || {},
    webauthn: config.webauthn || {},
  };
  return runtimeConfig;
};

export const getAuthConfig = () => runtimeConfig;