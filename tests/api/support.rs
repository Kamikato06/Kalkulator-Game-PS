use app::services::admin_session;
use laravel::testing::prelude::*;
use laravel::testing::{TestRequest, TestResponse};
use serde::Serialize;

pub const PASSWORD: &str = "Tr0ub4dor&3x";

/// A request that changes something, sent from the site itself as the browser does.
pub fn from_site(request: TestRequest) -> TestRequest {
    request
        .header("host", "kazugame.my.id")
        .header("origin", "https://kazugame.my.id")
}

pub async fn post(app: &Application, path: &str, body: impl Serialize) -> TestResponse {
    from_site(app.post(path)).json(body).await
}

/// The browser of a logged-in admin.
pub struct Admin {
    app: Application,
    session: String,
}

impl Admin {
    /// Creates the admin account, which also logs in.
    pub async fn set_up(app: &Application) -> Self {
        let response = post(app, "/api/admin/setup", json!({ "password": PASSWORD })).await;
        response.assert_created();

        Self {
            app: app.clone(),
            session: session_cookie(&response),
        }
    }

    pub fn get(&self, path: &str) -> TestRequest {
        self.app
            .get(path)
            .cookie(admin_session::COOKIE, &self.session)
    }

    pub async fn post(&self, path: &str, body: impl Serialize) -> TestResponse {
        self.send(self.app.post(path)).json(body).await
    }

    pub async fn put(&self, path: &str, body: impl Serialize) -> TestResponse {
        self.send(self.app.put(path)).json(body).await
    }

    pub async fn delete(&self, path: &str) -> TestResponse {
        self.send(self.app.delete(path)).await
    }

    fn send(&self, request: TestRequest) -> TestRequest {
        from_site(request).cookie(admin_session::COOKIE, &self.session)
    }
}

/// The session token that a response sets.
pub fn session_cookie(response: &TestResponse) -> String {
    let header = set_cookie(response);
    let (pair, _) = header.split_once(';').expect("the cookie has attributes");

    pair.strip_prefix("kazu_admin_session=")
        .expect("the cookie is the admin session")
        .to_owned()
}

pub fn set_cookie(response: &TestResponse) -> String {
    response
        .header("set-cookie")
        .expect("the response sets a cookie")
        .to_owned()
}
