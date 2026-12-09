// Dev environment, replaced by environment.prod.ts in production builds (angular.json).
import type { Environment } from './environment.type';

export const environment: Environment = {
  buildTag: 'dev',
  devBannerMode: 'full'
};
