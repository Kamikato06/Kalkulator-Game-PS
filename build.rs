fn main() {
    // `laravel::db::migrations!` reads the folder at compile time.
    println!("cargo::rerun-if-changed=database/migrations");
}
