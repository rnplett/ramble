import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

export const collections = {
  posts: defineCollection({
    loader: glob({ base: './src/posts', pattern: '**/*.md' }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      topic: z.string(),
      image: z.string().default('/valley.svg'),
      draft: z.boolean().default(false),
      private: z.boolean().default(false),
    }),
  }),
};
