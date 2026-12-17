// Material 3 源码页夹具
pub struct Theme {
    pub name: &'static str,
}

impl Theme {
    pub fn material() -> Self {
        Self { name: "Material 3" }
    }
}
