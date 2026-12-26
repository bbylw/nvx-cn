// 文档导航与元数据工具：分组、排序、路由和上下篇。
import type { CollectionEntry } from 'astro:content';
import { withBase } from './site';

export type DocEntry = CollectionEntry<'docs'>;
export type DocGroup = DocEntry['data']['group'];

export const groupOrder: DocGroup[] = ['use', 'dev', 'guest'];

export const groupLabels: Record<DocGroup, string> = {
  use: '使用',
  dev: '开发',
  guest: '客户机',
};

export const groupNotes: Record<DocGroup, string> = {
  use: '准备、构建、运行与 API',
  dev: '架构、交付与协作',
  guest: 'Ubuntu 与 Azure Linux',
};

export function sortDocs(entries: DocEntry[]): DocEntry[] {
  return [...entries].sort((a, b) => {
    const groupDelta = groupOrder.indexOf(a.data.group) - groupOrder.indexOf(b.data.group);
    if (groupDelta !== 0) return groupDelta;
    return a.data.order - b.data.order;
  });
}

export function groupDocs(entries: DocEntry[]): Record<DocGroup, DocEntry[]> {
  const sorted = sortDocs(entries);
  const pick = (group: DocGroup) => sorted.filter((entry) => entry.data.group === group);
  return {
    use: pick('use'),
    dev: pick('dev'),
    guest: pick('guest'),
  };
}

export function docPath(entry: DocEntry): string {
  return `/docs/${entry.id}/`;
}

export function docHref(entry: DocEntry): string {
  return withBase(docPath(entry));
}

export function docNeighbors(entries: DocEntry[], currentId: string): {
  prev: DocEntry | null;
  next: DocEntry | null;
} {
  const sorted = sortDocs(entries);
  const index = sorted.findIndex((entry) => entry.id === currentId);
  return {
    prev: index > 0 ? sorted[index - 1] : null,
    next: index >= 0 && index < sorted.length - 1 ? sorted[index + 1] : null,
  };
}
