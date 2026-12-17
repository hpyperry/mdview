//! Complete offline package builder for the current Markdown document.
//!
//! The package keeps the root-relative directory layout, copies original
//! assets, renders reachable Markdown documents to offline HTML and copies
//! reachable HTML documents with their local links rewritten.

use crate::assets::{
    APP_CSS, HIGHLIGHT_CSS, HIGHLIGHT_JS, MARKDOWN_CSS, ROBOTO_ITALIC, ROBOTO_MONO, ROBOTO_NORMAL,
};
use crate::encoding;
use crate::render::render_markdown_with_sourcepos;
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::io::Write;
use std::path::{Component, Path, PathBuf};

#[derive(Debug)]
pub struct BuiltPackage {
    pub temp: tempfile::TempPath,
    pub size: u64,
    pub files: usize,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum DocKind {
    Markdown,
    Html,
}

fn normalize_relative(base_doc: &str, raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.starts_with('#')
        || trimmed.starts_with("//")
        || trimmed.contains(':')
        || trimmed.starts_with("mailto:")
        || trimmed.starts_with("javascript:")
    {
        return None;
    }
    let path_part = trimmed.split(['#', '?']).next().unwrap_or("");
    if path_part.is_empty() {
        return None;
    }
    let decoded = percent_encoding::percent_decode_str(path_part)
        .decode_utf8_lossy()
        .replace('\\', "/");
    if decoded.contains('\0') {
        return None;
    }
    let candidate = if let Some(stripped) = decoded.strip_prefix('/') {
        PathBuf::from(stripped)
    } else {
        let parent = Path::new(base_doc).parent().unwrap_or(Path::new(""));
        parent.join(decoded)
    };
    let mut parts: Vec<String> = Vec::new();
    for component in candidate.components() {
        match component {
            Component::Normal(value) => parts.push(value.to_string_lossy().to_string()),
            Component::CurDir => {}
            Component::ParentDir => {
                parts.pop()?;
            }
            Component::RootDir | Component::Prefix(_) => return None,
        }
    }
    if parts.is_empty() {
        return None;
    }
    Some(parts.join("/"))
}

fn doc_kind(rel: &str) -> Option<DocKind> {
    let lower = rel.to_ascii_lowercase();
    if lower.ends_with(".md") || lower.ends_with(".markdown") {
        Some(DocKind::Markdown)
    } else if lower.ends_with(".html") || lower.ends_with(".htm") {
        Some(DocKind::Html)
    } else {
        None
    }
}

fn extract_html_refs(text: &str) -> Vec<String> {
    let mut refs = Vec::new();
    let bytes = text.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        let ch = bytes[index] as char;
        if ch.is_ascii_alphabetic() || ch == '_' {
            let start = index;
            while index < bytes.len() && {
                let b = bytes[index] as char;
                b.is_ascii_alphanumeric() || b == '-' || b == '_'
            } {
                index += 1;
            }
            let name = &text[start..index];
            let lower = name.to_ascii_lowercase();
            let wanted = matches!(lower.as_str(), "href" | "src" | "poster" | "srcset");
            let mut cursor = index;
            while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                cursor += 1;
            }
            if wanted && cursor < bytes.len() && bytes[cursor] == b'=' {
                cursor += 1;
                while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                    cursor += 1;
                }
                if cursor < bytes.len() && (bytes[cursor] == b'"' || bytes[cursor] == b'\'') {
                    let quote = bytes[cursor] as char;
                    cursor += 1;
                    let value_start = cursor;
                    while cursor < bytes.len() && bytes[cursor] as char != quote {
                        cursor += 1;
                    }
                    let value = &text[value_start..cursor];
                    if lower == "srcset" {
                        for candidate in value.split(',') {
                            if let Some(url) = candidate.split_whitespace().next() {
                                refs.push(url.to_string());
                            }
                        }
                    } else {
                        refs.push(value.to_string());
                    }
                    index = cursor;
                }
            }
            continue;
        }
        index += 1;
    }
    refs
}

fn extract_markdown_refs(text: &str) -> Vec<String> {
    let mut refs = extract_html_refs(text);
    let bytes = text.as_bytes();
    let mut mode = 0u8; // 1 = ordinary link, 2 = code span, 3 = fence
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'`' {
            let tick = bytes[index] as char;
            let _ = tick;
            if index + 1 < bytes.len() && bytes[index + 1] == b'`' {
                mode = if mode == 3 { 0 } else { 3 };
                index += 2;
                continue;
            }
            mode = if mode == 2 {
                0
            } else if mode == 0 {
                2
            } else {
                mode
            };
            index += 1;
            continue;
        }
        if mode == 0 && bytes[index] == b'\n' {
            // reset inline code state at line end
            mode = mode.min(1);
            index += 1;
            continue;
        }
        if mode <= 1 && bytes[index] == b']' && index + 1 < bytes.len() && bytes[index + 1] == b'('
        {
            let mut cursor = index + 2;
            while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                cursor += 1;
            }
            let start = cursor;
            if cursor < bytes.len() && bytes[cursor] == b'<' {
                cursor += 1;
                let close_start = cursor;
                while cursor < bytes.len() && bytes[cursor] != b'>' {
                    cursor += 1;
                }
                refs.push(text[close_start..cursor.min(text.len())].to_string());
            } else {
                let mut depth = 0usize;
                while cursor < bytes.len() {
                    let Some(ch) = text[cursor..].chars().next() else {
                        break;
                    };
                    if ch == '(' {
                        depth += 1;
                    } else if ch == ')' && depth == 0 {
                        break;
                    } else if ch == ')' {
                        depth -= 1;
                    } else if ch.is_whitespace() {
                        break;
                    }
                    cursor += ch.len_utf8();
                }
                refs.push(text[start..cursor].to_string());
            }
            index = cursor;
            continue;
        }
        if mode == 2 && bytes[index] == b'`' {
            mode = 0;
        }
        let _ = mode;
        index += 1;
    }
    refs
}

fn extract_css_refs(text: &str) -> Vec<String> {
    let mut refs = Vec::new();
    let lower = text.to_ascii_lowercase();
    let mut index = 0;
    while let Some(found) = lower[index..].find("url(") {
        let start = index + found + 4;
        let Some(end_rel) = text[start..].find(')') else {
            break;
        };
        let value = text[start..start + end_rel]
            .trim()
            .trim_matches(['"', '\''])
            .trim();
        if !value.is_empty() {
            refs.push(value.to_string());
        }
        index = start + end_rel + 1;
    }
    let mut index = 0;
    while let Some(found) = lower[index..].find("@import") {
        let start = index + found + 7;
        let tail = &text[start..];
        let trimmed = tail.trim_start();
        let offset = start + (tail.len() - trimmed.len());
        let value = if let Some(rest) = trimmed.strip_prefix("url(") {
            rest.split(')')
                .next()
                .unwrap_or("")
                .trim()
                .trim_matches(['"', '\''])
        } else if let Some(rest) = trimmed.strip_prefix('"') {
            rest.split('"').next().unwrap_or("")
        } else if let Some(rest) = trimmed.strip_prefix('\'') {
            rest.split('\'').next().unwrap_or("")
        } else {
            ""
        };
        if !value.is_empty() {
            refs.push(value.to_string());
        }
        index = offset + value.len().max(1);
    }
    refs
}

fn read_decoded(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    let decoded = encoding::decode(&bytes, true)?;
    Some(decoded.text)
}

fn safe_file(root: &Path, root_canon: &Path, rel: &str) -> Option<PathBuf> {
    if rel
        .split('/')
        .any(|part| part.is_empty() || part == "." || part == "..")
    {
        return None;
    }
    let path = root.join(rel);
    let canon = path.canonicalize().ok()?;
    if canon.starts_with(root_canon) && canon.is_file() {
        Some(canon)
    } else {
        None
    }
}

fn relative_url(from_pkg: &str, target_pkg: &str) -> String {
    let from_parts: Vec<&str> = from_pkg.split('/').collect();
    let to_parts: Vec<&str> = target_pkg.split('/').collect();
    let from_dir = &from_parts[..from_parts.len().saturating_sub(1)];
    let to_dir = &to_parts[..to_parts.len().saturating_sub(1)];
    let mut common = 0;
    while common < from_dir.len() && common < to_dir.len() && from_dir[common] == to_dir[common] {
        common += 1;
    }
    let mut parts: Vec<String> = Vec::new();
    for _ in common..from_dir.len() {
        parts.push("..".to_string());
    }
    for part in &to_dir[common..] {
        parts.push((*part).to_string());
    }
    if let Some(last) = to_parts.last() {
        parts.push((*last).to_string());
    }
    if parts.is_empty() {
        ".".to_string()
    } else {
        parts.join("/")
    }
}

fn rewrite_url(
    current_rel: &str,
    current_pkg: &str,
    raw: &str,
    map: &BTreeMap<String, String>,
) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.starts_with('#')
        || trimmed.starts_with("//")
        || trimmed.starts_with("data:")
        || trimmed.starts_with("blob:")
        || trimmed.starts_with("mailto:")
        || trimmed.starts_with("javascript:")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("https://")
    {
        return raw.to_string();
    }
    let (before_hash, hash) = match trimmed.find('#') {
        Some(pos) => (&trimmed[..pos], &trimmed[pos..]),
        None => (trimmed, ""),
    };
    let (path_part, query) = match before_hash.find('?') {
        Some(pos) => (&before_hash[..pos], &before_hash[pos..]),
        None => (before_hash, ""),
    };
    let Some(target_rel) = normalize_relative(current_rel, path_part) else {
        return raw.to_string();
    };
    let Some(target_pkg) = map.get(&target_rel) else {
        return raw.to_string();
    };
    let rel_url = relative_url(current_pkg, target_pkg);
    format!("{rel_url}{query}{hash}")
}

fn rewrite_srcset(
    current_rel: &str,
    current_pkg: &str,
    value: &str,
    map: &BTreeMap<String, String>,
) -> String {
    value
        .split(',')
        .map(|candidate| {
            let trimmed = candidate.trim();
            if trimmed.is_empty() {
                return String::new();
            }
            let mut parts = trimmed.split_whitespace();
            let url = parts.next().unwrap_or("");
            let descriptor = parts.collect::<Vec<_>>().join(" ");
            let rewritten = rewrite_url(current_rel, current_pkg, url, map);
            if descriptor.is_empty() {
                rewritten
            } else {
                format!("{rewritten} {descriptor}")
            }
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn rewrite_html_text(
    text: &str,
    current_rel: &str,
    current_pkg: &str,
    map: &BTreeMap<String, String>,
) -> String {
    let mut out = String::with_capacity(text.len());
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let ch = bytes[i] as char;
        if ch.is_ascii_alphabetic() || ch == '_' {
            let start = i;
            while i < bytes.len() && {
                let b = bytes[i] as char;
                b.is_ascii_alphanumeric() || b == '-' || b == '_'
            } {
                i += 1;
            }
            let name = &text[start..i];
            let lower = name.to_ascii_lowercase();
            out.push_str(name);
            if matches!(lower.as_str(), "href" | "src" | "poster" | "srcset") {
                let mut cursor = i;
                while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                    cursor += 1;
                }
                if cursor < bytes.len() && bytes[cursor] == b'=' {
                    out.push_str(&text[i..=cursor]);
                    cursor += 1;
                    while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                        out.push(bytes[cursor] as char);
                        cursor += 1;
                    }
                    if cursor < bytes.len() && (bytes[cursor] == b'"' || bytes[cursor] == b'\'') {
                        let quote = bytes[cursor] as char;
                        out.push(quote);
                        cursor += 1;
                        let value_start = cursor;
                        while cursor < bytes.len() && bytes[cursor] as char != quote {
                            cursor += 1;
                        }
                        let value = &text[value_start..cursor];
                        let rewritten = if lower == "srcset" {
                            rewrite_srcset(current_rel, current_pkg, value, map)
                        } else {
                            rewrite_url(current_rel, current_pkg, value, map)
                        };
                        out.push_str(&rewritten);
                        if cursor < bytes.len() {
                            out.push(quote);
                            cursor += 1;
                        }
                        i = cursor;
                        continue;
                    }
                }
            }
            continue;
        }
        let c = text[i..].chars().next().unwrap();
        out.push(c);
        i += c.len_utf8();
    }
    out
}

fn rewrite_css_text(text: &str, current_rel: &str, map: &BTreeMap<String, String>) -> String {
    let mut out = text.to_string();
    let lower = out.to_ascii_lowercase();
    let mut positions = Vec::new();
    let mut index = 0;
    while let Some(found) = lower[index..].find("url(") {
        let start = index + found + 4;
        let Some(end_rel) = out[start..].find(')') else {
            break;
        };
        let raw = out[start..start + end_rel].trim().to_string();
        let unquoted = raw.trim_matches(['"', '\'']).trim();
        positions.push((start, start + end_rel, unquoted.to_string()));
        index = start + end_rel + 1;
    }
    for (start, end, value) in positions.into_iter().rev() {
        let rewritten = rewrite_url(current_rel, current_rel, &value, map);
        out.replace_range(start..end, &format!("\"{rewritten}\""));
    }
    out
}

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = u32::from(chunk[0]);
        let b1 = if chunk.len() > 1 {
            u32::from(chunk[1])
        } else {
            0
        };
        let b2 = if chunk.len() > 2 {
            u32::from(chunk[2])
        } else {
            0
        };
        out.push(TABLE[((b0 >> 2) & 63) as usize] as char);
        out.push(TABLE[(((b0 << 4) | (b1 >> 4)) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[(((b1 << 2) | (b2 >> 6)) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(b2 & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn strip_font_faces(css: &str) -> String {
    let mut out = String::with_capacity(css.len());
    let mut rest = css;
    while let Some(index) = rest.find("@font-face") {
        out.push_str(&rest[..index]);
        let after = &rest[index + "@font-face".len()..];
        if let Some(end) = after.find('}') {
            rest = &after[end + 1..];
        } else {
            rest = "";
        }
    }
    out.push_str(rest);
    out
}

/// 导出离线包时内嵌 Roboto / Roboto Mono 拉丁子集，去除站点字体 URL。
fn offline_fonts_css() -> String {
    let face = |family: &str, style: &str, weight: &str, bytes: &[u8]| {
        format!(
            "@font-face{{font-family:\"{family}\";font-style:{style};font-weight:{weight};font-display:swap;src:url(\"data:font/woff2;base64,{}\") format(\"woff2\");}}",
            base64_encode(bytes)
        )
    };
    format!(
        "{}\n{}\n{}",
        face("Roboto", "normal", "100 900", ROBOTO_NORMAL),
        face("Roboto", "italic", "100 900", ROBOTO_ITALIC),
        face("Roboto Mono", "normal", "100 700", ROBOTO_MONO)
    )
}

const OFFLINE_EXTRA_CSS: &str = "\nhtml, body { height: auto; overflow: visible; }\nhtml { background: var(--surface); }\nbody { margin: 0; background: var(--surface); color: var(--fg); }\nbody > .doc-prose { padding: 0 16px 48px; }\n.doc-prose .markdown-body { max-width: min(1200px, calc(100vw - 32px)); margin: 0 auto; padding: 25px 30px 40px; }\nhtml.no-export-js .copy-btn { display: none; }\n@media print { .code-bar, .copy-btn { display: none; } body > .doc-prose { padding: 0; } .doc-prose .markdown-body { max-width: none; padding: 0; } }\n";

const OFFLINE_PAGE_SCRIPT: &str = r#"<script>
(function () {
  document.documentElement.classList.remove('no-export-js');
  var NS = 'http://www.w3.org/2000/svg';
  function language(code) {
    var match = (code.className || '').match(/(?:^|\s)language-([\w-]+)/);
    return match ? match[1] : '代码';
  }
  function addCopyUi() {
    var codes = document.querySelectorAll('.markdown-body pre > code');
    for (var i = 0; i < codes.length; i += 1) {
      var code = codes[i];
      var pre = code.parentElement;
      var block = pre.closest('.code-block');
      if (!block) {
        block = document.createElement('div');
        block.className = 'code-block';
        pre.parentNode.insertBefore(block, pre);
        block.appendChild(pre);
      }
      var bar = document.createElement('div');
      bar.className = 'code-bar';
      var lang = document.createElement('span');
      lang.className = 'lang';
      lang.textContent = language(code);
      var button = document.createElement('button');
      button.className = 'copy-btn';
      button.type = 'button';
      button.setAttribute('aria-label', '复制代码');
      var label = document.createElement('span');
      label.className = 'copy-label';
      label.textContent = '复制';
      button.appendChild(label);
      bar.appendChild(lang);
      bar.appendChild(button);
      block.insertBefore(bar, pre);
      if (window.hljs && /(?:^|\s)language-[\w-]+/.test(code.className || '') && (code.textContent || '').length <= 256 * 1024) {
        try { window.hljs.highlightElement(code); } catch (error) {}
      }
    }
  }
  function copyText(text, done) {
    function legacy() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (error) {}
      area.remove();
      if (!ok) throw new Error('copy failed');
    }
    done = done || legacy;
    return done();
  }
  document.addEventListener('click', function (event) {
    var button = event.target && event.target.closest ? event.target.closest('.copy-btn') : null;
    if (!button) return;
    var block = button.closest('.code-block');
    var code = block ? block.querySelector('pre > code') : null;
    if (!code) return;
    var label = button.querySelector('.copy-label');
    var text = code.textContent || '';
    function finish(ok) {
      if (label) label.textContent = ok ? '已复制' : '复制失败';
      setTimeout(function () { if (label) label.textContent = '复制'; }, 1200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { finish(true); }, function () {
        try { copyText(text); finish(true); } catch (error) { finish(false); }
      });
    } else {
      try { copyText(text); finish(true); } catch (error) { finish(false); }
    }
  });
  addCopyUi();
})();
</script>"#;

fn markdown_page_path(rel: &str, entry_rel: &str) -> String {
    if rel == entry_rel {
        "index.html".to_string()
    } else {
        format!("{rel}.html")
    }
}

fn package_path(rel: &str, kind: Option<DocKind>, entry_rel: &str) -> String {
    match kind {
        Some(DocKind::Markdown) => markdown_page_path(rel, entry_rel),
        _ => rel.to_string(),
    }
}

/// Build the complete zip package. `entry_rel` is the Markdown document
/// currently open in the browser.
pub fn build_zip(
    root: &Path,
    entry_rel: &str,
    follow_links: bool,
    _style: &str,
    theme: &str,
) -> std::io::Result<BuiltPackage> {
    let root_canon = root.canonicalize().unwrap_or_else(|_| root.to_path_buf());
    let entry_rel = entry_rel.trim_start_matches('/').to_string();
    let mut docs: Vec<(String, DocKind)> = Vec::new();
    let mut assets: BTreeSet<String> = BTreeSet::new();
    let mut seen_docs: BTreeSet<String> = BTreeSet::new();
    let mut seen_assets: BTreeSet<String> = BTreeSet::new();
    let mut queue: VecDeque<(String, DocKind)> = VecDeque::new();
    if let Some(kind) = doc_kind(&entry_rel)
        && kind == DocKind::Markdown
    {
        queue.push_back((entry_rel.clone(), kind));
        seen_docs.insert(entry_rel.clone());
    }
    while let Some((rel, kind)) = queue.pop_front() {
        docs.push((rel.clone(), kind));
        let Some(path) = safe_file(root, &root_canon, &rel) else {
            continue;
        };
        let text = match kind {
            DocKind::Markdown => match read_decoded(&path) {
                Some(source) => render_markdown_with_sourcepos(&source, &rel),
                None => continue,
            },
            DocKind::Html => std::fs::read_to_string(&path).unwrap_or_default(),
        };
        let refs = if kind == DocKind::Markdown {
            extract_markdown_refs(&text)
        } else {
            extract_html_refs(&text)
        };
        for raw in refs {
            let Some(target) = normalize_relative(&rel, &raw) else {
                continue;
            };
            let Some(target_path) = safe_file(root, &root_canon, &target) else {
                continue;
            };
            match doc_kind(&target) {
                Some(target_kind) if follow_links => {
                    if seen_docs.insert(target.clone()) {
                        queue.push_back((target.clone(), target_kind));
                    }
                }
                Some(_) => {
                    // Untrusted roots do not follow linked documents.
                }
                None => {
                    if seen_assets.insert(target.clone()) {
                        assets.insert(target.clone());
                        if target.to_ascii_lowercase().ends_with(".css")
                            && let Ok(css) = std::fs::read_to_string(&target_path)
                        {
                            for css_raw in extract_css_refs(&css) {
                                let Some(css_target) = normalize_relative(&target, &css_raw) else {
                                    continue;
                                };
                                if safe_file(root, &root_canon, &css_target).is_some()
                                    && doc_kind(&css_target).is_none()
                                    && seen_assets.insert(css_target.clone())
                                {
                                    assets.insert(css_target);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let mut map: BTreeMap<String, String> = BTreeMap::new();
    for (rel, kind) in &docs {
        map.insert(rel.clone(), package_path(rel, Some(*kind), &entry_rel));
    }
    for rel in &assets {
        map.insert(rel.clone(), rel.clone());
    }

    let mut page_entries: BTreeMap<String, Vec<u8>> = BTreeMap::new();
    let css = format!(
        "{}
{}
{}
{}
{}",
        offline_fonts_css(),
        strip_font_faces(APP_CSS),
        MARKDOWN_CSS,
        HIGHLIGHT_CSS,
        OFFLINE_EXTRA_CSS
    );
    page_entries.insert("_mdview/offline.css".to_string(), css.into_bytes());
    page_entries.insert(
        "_mdview/highlight.min.js".to_string(),
        HIGHLIGHT_JS.to_vec(),
    );

    let normalized_theme = if theme == "dark" { "dark" } else { "light" };

    for (rel, kind) in &docs {
        let Some(path) = safe_file(root, &root_canon, rel) else {
            continue;
        };
        let pkg_path = map.get(rel).cloned().unwrap_or_else(|| rel.clone());
        match kind {
            DocKind::Markdown => {
                let Some(source) = read_decoded(&path) else {
                    continue;
                };
                let rendered = render_markdown_with_sourcepos(&source, rel);
                let rewritten = rewrite_html_text(&rendered, rel, &pkg_path, &map);
                let depth = pkg_path.matches('/').count();
                let prefix = "../".repeat(depth);
                let title = Path::new(rel)
                    .file_name()
                    .and_then(|name| name.to_str())
                    .unwrap_or("document");
                let page = format!(
                    "<!doctype html><html lang=\"zh-CN\" class=\"no-export-js\" data-theme=\"{normalized_theme}\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>{title}</title><link rel=\"stylesheet\" href=\"{prefix}_mdview/offline.css\"><script src=\"{prefix}_mdview/highlight.min.js\"></script></head><body><div class=\"doc-prose\" data-mdview-markdown=\"1\"><article class=\"markdown-body\">{rewritten}</article></div>{OFFLINE_PAGE_SCRIPT}</body></html>"
                );
                page_entries.insert(pkg_path, page.into_bytes());
            }
            DocKind::Html => {
                let Ok(bytes) = std::fs::read(&path) else {
                    continue;
                };
                let text = String::from_utf8_lossy(&bytes).to_string();
                let rewritten = rewrite_html_text(&text, rel, &pkg_path, &map);
                page_entries.insert(pkg_path, rewritten.into_bytes());
            }
        }
    }

    for rel in &assets {
        let Some(path) = safe_file(root, &root_canon, rel) else {
            continue;
        };
        if rel.to_ascii_lowercase().ends_with(".css") {
            let Ok(bytes) = std::fs::read(&path) else {
                continue;
            };
            let text = String::from_utf8_lossy(&bytes).to_string();
            let rewritten = rewrite_css_text(&text, rel, &map);
            page_entries.insert(rel.clone(), rewritten.into_bytes());
        }
    }

    let mut temp = tempfile::Builder::new()
        .prefix("mdview-offline-")
        .suffix(".zip")
        .tempfile()?;
    let files_count = page_entries.len() + assets.len();
    {
        let mut writer = zip::ZipWriter::new(temp.as_file_mut());
        let file_options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored)
            .unix_permissions(0o644);
        for (name, bytes) in &page_entries {
            if name.ends_with(".css") && assets.contains(name) {
                // rewritten CSS already in page_entries
            }
            writer
                .start_file(name, file_options)
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            writer.write_all(bytes)?;
        }
        for rel in &assets {
            if rel.to_ascii_lowercase().ends_with(".css") && page_entries.contains_key(rel) {
                continue;
            }
            let Some(path) = safe_file(root, &root_canon, rel) else {
                continue;
            };
            let Ok(mut file) = std::fs::File::open(path) else {
                continue;
            };
            writer
                .start_file(rel, file_options)
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            std::io::copy(&mut file, &mut writer)?;
        }
        writer
            .finish()
            .map_err(|e| std::io::Error::other(e.to_string()))?;
    }
    temp.as_file_mut().flush()?;
    let size = temp.as_file().metadata()?.len();
    let temp = temp.into_temp_path();
    Ok(BuiltPackage {
        temp,
        size,
        files: files_count,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_refs_preserve_multibyte_links() {
        let text = "<p><code>[说明](目录/标.md)</code> <a href=\"/目录/标.md\">中文</a></p>";
        let refs = extract_markdown_refs(text);
        assert!(refs.iter().any(|item| item == "目录/标.md"), "{refs:?}");
        assert!(refs.iter().any(|item| item == "/目录/标.md"), "{refs:?}");
    }

    #[test]
    fn build_zip_handles_chinese_markdown_links() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::create_dir_all(root.join("目录")).unwrap();
        std::fs::write(root.join("目录").join("标.md"), "# 标\n").unwrap();
        std::fs::write(
            root.join("doc.md"),
            "# 文档\n\n[标](目录/标.md)\n\n`[说明](目录/标.md)`\n",
        )
        .unwrap();
        let built = build_zip(root, "doc.md", true, "xcode", "light").unwrap();
        assert!(built.size > 0);
        let mut archive = zip::ZipArchive::new(std::fs::File::open(&built.temp).unwrap()).unwrap();
        let names: Vec<String> = (0..archive.len())
            .map(|index| archive.by_index(index).unwrap().name().unwrap().to_string())
            .collect();
        assert!(names.iter().any(|name| name == "index.html"), "{names:?}");
        assert!(
            names.iter().any(|name| name == "目录/标.md.html"),
            "{names:?}"
        );
        let mut index_html = String::new();
        std::io::Read::read_to_string(&mut archive.by_name("index.html").unwrap(), &mut index_html)
            .unwrap();
        assert!(
            index_html.contains("href=\"目录/标.md.html\""),
            "{index_html}"
        );
        assert!(!index_html.contains("data-style="), "{index_html}");
        let mut offline_css = String::new();
        std::io::Read::read_to_string(
            &mut archive.by_name("_mdview/offline.css").unwrap(),
            &mut offline_css,
        )
        .unwrap();
        assert!(offline_css.contains("@font-face"), "{offline_css:.200}");
        assert!(offline_css.contains("Roboto Mono"), "{offline_css:.200}");
        assert_eq!(
            offline_css.matches("data:font/woff2;base64,").count(),
            3,
            "offline css should embed three font faces"
        );
        assert!(!offline_css.contains("mdview.invalid"), "stale font host");
        assert!(
            !offline_css.contains("/_assets/roboto-latin-wght-normal.woff2"),
            "offline css should not reference server font URL"
        );
    }
}
