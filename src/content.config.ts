// 文档集合：src/content/docs 下的 Markdown 由本集合统一校验与渲染。
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const docs = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/docs',
    // 保留文件名中的点号与嵌套目录，例如 guests/ubuntu。
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    group: z.enum(['use', 'dev', 'guest']),
    order: z.number(),
  }),
});

export const collections = { docs };
