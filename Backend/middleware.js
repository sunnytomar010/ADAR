import cors from 'cors';

const setupMiddleware = (app) => {
  // Middleware
  app.use(cors());
};

export default setupMiddleware;
