// src/models/project.ts
export type Project = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt?: number;
  description?: string;
  /**
   * Standing instructions for the project (v0.11): the prompt at the
   * top of every context pack. Absent when none have been written.
   */
  instructions?: string;
};
