import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
export const collections = {
  work: defineCollection({
    loader: glob({ pattern: '*.mdx', base: './src/content/work' }),
    schema: z.object({
      name: z.string(), title: z.string(), subtitle: z.string(), description: z.string(),
      next: z.object({ name: z.string(), line: z.string(), href: z.string() }),
    }),
  }),
};
