import type { componentsRegistryZhCn } from '../../../zh-CN/enterprise/components/registry.js';

export const componentsRegistryEnUs = {
  eyebrow: 'Composition registry',
  title: 'Integrated SDKWork components',
  description: 'Component selection is owned by the repository contract. Runtime construction stays in the application composition root, while workflows consume narrow service ports.',
  ariaLabel: 'Integrated components',
  uploadEyebrow: 'Upload boundary',
  uploadTitle: 'All file uploads go through Drive',
  uploadDescription: 'The shell exposes a Drive upload port backed by the generated Drive app SDK uploader. It never calls storage endpoints directly or constructs manual authorization headers.',
} as const satisfies Readonly<Record<keyof typeof componentsRegistryZhCn, string>>;
