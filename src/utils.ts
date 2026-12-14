import express from "express";
import { z } from "zod";

export function validateUuidParam(paramName: string) {
  return (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    const value = req.params[paramName];
    if (!z.string().uuid().safeParse(value).success) {
      return res.status(404).json({ error: "application not found" });
    }
    next();
  };
}
