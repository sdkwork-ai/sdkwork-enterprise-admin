//! API assembly for sdkwork-enterprise-admin.
//! Application bootstrap lives in `bootstrap.rs`; route inventory is in `assembly-manifest.json`.

mod bootstrap;
mod generated;

pub use bootstrap::{assemble_api_router, ApiAssembly, ApiAssemblyContext, assemble_app_api_contribution, assemble_backend_api_contribution, assemble_open_api_contribution, assemble_internal_api_contribution, web_module};

pub fn assembly_route_count() -> usize {
    generated::ROUTE_CRATE_COUNT
}
