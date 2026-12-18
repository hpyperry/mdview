// Material 3 统一源码页夹具
pub struct Theme {
    pub name: &'static str,
}

impl Theme {
    pub fn material() -> Self {
        Self { name: "Material 3" }
    }
}
