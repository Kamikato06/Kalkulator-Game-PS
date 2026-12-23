//! The Vercel function that serves every `/api/*` request.

use tower::ServiceBuilder;
use vercel_runtime::Error;
use vercel_runtime::axum::VercelLayer;

#[tokio::main]
async fn main() -> Result<(), Error> {
    let app = app::configure().create();
    let _logs = app.init_logging()?;
    app.boot().await?;

    let service = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(app.into_router());

    vercel_runtime::run(service).await
}
