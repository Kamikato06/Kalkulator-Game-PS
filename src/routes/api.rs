use laravel::http::middleware::LimitBody;
use laravel::prelude::*;

use crate::http::handlers::{admin, cover_images, games, harddisks, maintenance, orders, uploads};
use crate::http::middleware::{OrderLimit, require_admin, throttle_orders};

/// The API, under the `/api` prefix.
pub fn routes(route: &mut Router) {
    route.get("/maintenance", maintenance::show);
    route.get("/games", games::index);
    route.get("/harddisks", harddisks::index);
    route.get("/steam-image", cover_images::show);
    route
        .post("/orders", orders::store)
        .middleware(throttle_orders(OrderLimit::Save));
    route
        .post("/send-order", orders::send)
        .middleware(throttle_orders(OrderLimit::Send));

    route.get("/admin/status", admin::auth::status);
    route.post("/admin/setup", admin::auth::setup);
    route.post("/admin/login", admin::auth::login);
    route.post("/admin/logout", admin::auth::logout);

    route.middleware(require_admin).group(|route| {
        route.post("/games", games::store);
        route.put("/games/{id}", games::update);
        route.delete("/games/{id}", games::destroy);

        route.post("/harddisks", harddisks::store);
        route.put("/harddisks/{id}", harddisks::update);
        route.delete("/harddisks/{id}", harddisks::destroy);

        // A 3.5 MB image grows by a third when it's encoded as Base64.
        route
            .post("/upload-image", uploads::store)
            .middleware(LimitBody::megabytes(6));

        route.get("/admin/orders", admin::orders::index);
        route.post("/admin/maintenance", admin::maintenance::update);
        route.get("/admin/smtp", admin::smtp::show);
        route.post("/admin/smtp", admin::smtp::update);
        route.post("/admin/change-password", admin::auth::change_password);
    });
}
