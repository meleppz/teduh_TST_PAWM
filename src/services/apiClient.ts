import { API_URL } from '@/config';

import { createApiClient } from './api';

/** The one client for the Teduh microservice, using the address from .env. */
export const api = createApiClient(API_URL);
