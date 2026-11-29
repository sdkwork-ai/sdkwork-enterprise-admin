//! API assembly bootstrap for sdkwork-enterprise-admin.

use axum::Router;
use std::sync::Arc;
use sdkwork_web_bootstrap::{AlwaysReady, ApiAssemblyContribution, ReadinessCheck, WebModule};
use sdkwork_web_core::{DomainContextInjector, HttpRouteManifest};

pub type ApiAssembly = ApiAssemblyContribution;

pub struct ApiAssemblyContext {
    pub domain_context_injectors: Vec<Arc<dyn DomainContextInjector>>,
    pub readiness_check: Arc<dyn ReadinessCheck>,
}

pub async fn assemble_api_router(context: ApiAssemblyContext) -> Result<ApiAssembly, String> {
    ApiAssemblyContribution::from_manifest(
        "sdkwork-enterprise-admin",
        "SDKWork enterprise-admin API",
        Router::new(),
        HttpRouteManifest::from_owned_routes(Vec::new()),
        context.domain_context_injectors,
        context.readiness_check,
    )
}

pub async fn assemble_app_api_contribution(context: ApiAssemblyContext) -> Result<ApiAssembly, String> {
    ApiAssemblyContribution::from_manifest(
        "sdkwork-enterprise-admin",
        "SDKWork enterprise-admin App API",
        Router::new(),
        HttpRouteManifest::from_owned_routes(Vec::new()),
        context.domain_context_injectors,
        context.readiness_check,
    )
}

pub async fn assemble_backend_api_contribution(context: ApiAssemblyContext) -> Result<ApiAssembly, String> {
    ApiAssemblyContribution::from_manifest(
        "sdkwork-enterprise-admin",
        "SDKWork enterprise-admin Backend API",
        Router::new(),
        HttpRouteManifest::from_owned_routes(Vec::new()),
        context.domain_context_injectors,
        context.readiness_check,
    )
}

pub async fn assemble_open_api_contribution(context: ApiAssemblyContext) -> Result<ApiAssembly, String> {
    ApiAssemblyContribution::from_manifest(
        "sdkwork-enterprise-admin",
        "SDKWork enterprise-admin Open API",
        Router::new(),
        HttpRouteManifest::from_owned_routes(Vec::new()),
        context.domain_context_injectors,
        context.readiness_check,
    )
}

pub async fn assemble_internal_api_contribution(context: ApiAssemblyContext) -> Result<ApiAssembly, String> {
    ApiAssemblyContribution::from_manifest(
        "sdkwork-enterprise-admin",
        "SDKWork enterprise-admin Internal API",
        Router::new(),
        HttpRouteManifest::from_owned_routes(Vec::new()),
        context.domain_context_injectors,
        context.readiness_check,
    )
}

pub async fn web_module() -> Result<WebModule, String> {
    let context = ApiAssemblyContext {
        domain_context_injectors: Vec::new(),
        readiness_check: Arc::new(AlwaysReady),
    };
    Ok(WebModule::from_contribution(assemble_api_router(context).await?))
}
