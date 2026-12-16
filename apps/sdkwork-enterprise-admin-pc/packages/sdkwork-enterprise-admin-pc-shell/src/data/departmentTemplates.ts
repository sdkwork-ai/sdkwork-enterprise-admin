// Industry department template helpers.
//
// The template catalog is owned by the IAM backend (`department_templates`
// exposed through the generated IAM backend SDK). This module keeps only the
// pure tree helpers the organization console uses to preview and instantiate a
// template; it holds no template content of its own.

import type {
  OrganizationDepartmentTemplate,
  OrganizationDepartmentTemplateNode,
} from '@sdkwork/enterprise-admin-pc-core';

export type DepartmentTemplateNode = OrganizationDepartmentTemplateNode;
export type DepartmentTemplate = OrganizationDepartmentTemplate;

export interface FlattenedTemplateNode {
  readonly node: DepartmentTemplateNode;
  readonly depth: number;
}

export function flattenDepartmentTemplate(root: DepartmentTemplateNode): readonly FlattenedTemplateNode[] {
  const flattened: FlattenedTemplateNode[] = [];
  const visit = (node: DepartmentTemplateNode, depth: number): void => {
    flattened.push({ node, depth });
    for (const child of node.children ?? []) visit(child, depth + 1);
  };
  visit(root, 0);
  return flattened;
}

export function countTemplateDepartments(template: DepartmentTemplate): number {
  return flattenDepartmentTemplate(template.root).length;
}

export function templateMaxDepth(template: DepartmentTemplate): number {
  return flattenDepartmentTemplate(template.root).reduce((max, entry) => Math.max(max, entry.depth + 1), 0);
}
