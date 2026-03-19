import type { Express, RequestHandler } from "express";

export function getSession() {
  return (_req: any, _res: any, next: any) => next();
}

export async function setupAuth(_app: Express) {
}

export const isAuthenticated: RequestHandler = (_req, _res, next) => {
  next();
};
