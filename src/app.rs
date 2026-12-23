use laravel::Application;
use laravel::config::mail::MailerConfig;
use laravel::errors;
use laravel::foundation::ApplicationBuilder;
use laravel::http::middleware::{HandleCors, TrimStrings, TrustHosts};
use laravel::prelude::*;
use laravel::validation::InvalidInput;
use serde_json::json;

use crate::http::middleware::{default_to_no_store, require_same_origin};
use crate::mail::gmail::{self, GmailTransport};
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

/// The application, shared by the console (`src/main.rs`), Vercel (`api/index.rs`), and the tests.
pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_routing(|routing, _| {
            routing.api(routes::api::routes);
        })
        .with_config(|config, _| {
            config
                .mail
                .add_mailer(gmail::MAILER, MailerConfig::custom(gmail::MAILER));
        })
        .with_services(|app| {
            app.mail()
                .extend(gmail::MAILER, async |_app, _mailer| Ok(GmailTransport));
        })
        .with_middleware(|middleware, _| {
            // Vercel already routes by domain, and no response contains an absolute URL built
            // from the Host header, so `APP_URL` doesn't have to be configured per deployment.
            middleware.remove::<TrustHosts>();
            // Only the site itself calls the API, so other origins get no CORS headers.
            middleware.remove::<HandleCors>();
            middleware.replace(TrimStrings::except(["currentPassword", "newPassword"]));
            middleware.prepend(default_to_no_store);
            middleware.api(|api| {
                api.prepend(require_same_origin);
            });
        })
        .with_errors(|errors, _| {
            errors.respond(|response, error, _request| {
                // The frontend reads every failure as `{ "error": message }`, and treats
                // rejected input as a plain 400.
                let status = if error.downcast_ref::<InvalidInput>().is_some() {
                    StatusCode::BAD_REQUEST
                } else {
                    response.status()
                };
                let body = json!({ "error": errors::public_message(error) });

                response.with_body(Json(body)).with_status(status)
            });
        })
        .with_migrations(migrations())
}
