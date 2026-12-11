/**
 * Structural catalog ports the agent editor consumes for its pickers.
 *
 * The catalogs themselves belong to other owning modules (models, skills,
 * knowledgebase, mcp, memory); the composition root adapts those services to
 * these option lists and injects them here. Every method is optional: a host
 * that cannot serve a catalog omits it and the editor hides that picker
 * instead of rendering a dead control (the owning console's
 * `hiddenCapabilities` rule).
 */
export interface EnterpriseAgentCatalogOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

export interface EnterpriseAgentEditorCatalogs {
  /** Runtime model identifiers (`model` keys) with display labels. */
  readonly listModels?: (signal?: AbortSignal) => Promise<readonly EnterpriseAgentCatalogOption[]>;
  /** Knowledge spaces that can be attached to the agent. */
  readonly listKnowledgeBases?: (signal?: AbortSignal) => Promise<readonly EnterpriseAgentCatalogOption[]>;
  /** Skill packages that can be bound to the agent (`skillKey` values). */
  readonly listSkills?: (signal?: AbortSignal) => Promise<readonly EnterpriseAgentCatalogOption[]>;
  /** MCP servers that can be attached (`serverKey` values). */
  readonly listMcpServers?: (signal?: AbortSignal) => Promise<readonly EnterpriseAgentCatalogOption[]>;
  /** Memory spaces the agent's memory can be attached to. */
  readonly listMemorySpaces?: (signal?: AbortSignal) => Promise<readonly EnterpriseAgentCatalogOption[]>;
}
