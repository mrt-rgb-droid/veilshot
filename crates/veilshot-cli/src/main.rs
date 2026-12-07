//! VeilShot CLI — Otomatik OCR + Manuel Kutu/Yuvarlak + Ters Sansur + Toplu Klasor Sansurleme.

use clap::{Parser, Subcommand, ValueEnum};
use std::fs;
use std::path::{Path, PathBuf};
use veilshot_core::{
    generate_demo_png, redact_shapes_and_zeroize, Detector, Profile, Rect, RedactionMode,
    RedactionShape, RedactionStyle, RulesConfig, SensitiveBytes,
};
use veilshot_ocr::{DemoOcrEngine, OcrEngine, TesseractOcrEngine};

#[derive(Parser)]
#[command(
    name = "veilshot",
    version,
    about = "%100 Cevrimdisi, yuksek guvenlikli ekran goruntusu otomatik ve manuel sansurleyici"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Copy, Clone, ValueEnum)]
enum CliProfile {
    Daily,
    Developer,
    Max,
}

#[derive(Copy, Clone, ValueEnum)]
enum CliStyle {
    Solid,
    Smart,
    Mosaic,
}

#[derive(Copy, Clone, ValueEnum)]
enum CliOcrEngine {
    Tesseract,
    Demo,
    None,
}

#[derive(Subcommand)]
enum Commands {
    /// Metin icindeki hassas verileri tarar (varsayilan maskeli)
    ScanText {
        text: String,
        #[arg(long, value_enum, default_value_t = CliProfile::Developer)]
        profile: CliProfile,
        #[arg(long)]
        rules: Option<PathBuf>,
        /// Para tutarlarini / bakiyeleri (TL, $, €) de gizle
        #[arg(long, default_value_t = false)]
        hide_amounts: bool,
        #[arg(long, default_value_t = false)]
        strict: bool,
        #[arg(long, default_value_t = false)]
        show_raw: bool,
    },
    /// Tek bir ekran goruntusunu sansurler (OCR + manuel kutu/yuvarlak + ters sansur)
    Redact {
        input: PathBuf,
        #[arg(short, long)]
        output: PathBuf,
        #[arg(long, value_enum, default_value_t = CliOcrEngine::Tesseract)]
        engine: CliOcrEngine,
        #[arg(long, value_enum, default_value_t = CliStyle::Solid)]
        style: CliStyle,
        #[arg(long, value_enum, default_value_t = CliProfile::Developer)]
        profile: CliProfile,
        #[arg(long)]
        rules: Option<PathBuf>,
        #[arg(long, default_value_t = false)]
        hide_amounts: bool,
        #[arg(long, default_value_t = false)]
        invert: bool,
        #[arg(long, default_value_t = false)]
        strict: bool,
        #[arg(long = "box", value_name = "X,Y,W,H")]
        boxes: Vec<String>,
        #[arg(long = "circle", value_name = "CX,CY,RX,RY")]
        circles: Vec<String>,
    },
    /// Bir klasordeki tum PNG/JPG ekran goruntulerini toplu olarak sansurler
    RedactDir {
        /// Girdi klasoru
        input_dir: PathBuf,
        /// Cikti klasoru (yoksa otomatik olusturulur)
        #[arg(short, long)]
        output_dir: PathBuf,
        #[arg(long, value_enum, default_value_t = CliOcrEngine::Tesseract)]
        engine: CliOcrEngine,
        #[arg(long, value_enum, default_value_t = CliStyle::Solid)]
        style: CliStyle,
        #[arg(long, value_enum, default_value_t = CliProfile::Developer)]
        profile: CliProfile,
        #[arg(long)]
        rules: Option<PathBuf>,
        #[arg(long, default_value_t = false)]
        hide_amounts: bool,
        #[arg(long, default_value_t = false)]
        strict: bool,
    },
    /// Test icin ornek PNG gorseli uretir
    GenerateDemo { output: PathBuf },
}

fn to_core_profile(p: CliProfile) -> Profile {
    match p {
        CliProfile::Daily => Profile::Daily,
        CliProfile::Developer => Profile::Developer,
        CliProfile::Max => Profile::MaxPrivacy,
    }
}

fn to_core_style(s: CliStyle) -> RedactionStyle {
    match s {
        CliStyle::Solid => RedactionStyle::Solid { r: 15, g: 23, b: 42 },
        CliStyle::Smart => RedactionStyle::SmartFill,
        CliStyle::Mosaic => RedactionStyle::Mosaic { block_size: 12 },
    }
}

fn build_detector(
    profile: CliProfile,
    rules_path: Option<&Path>,
    strict: bool,
    hide_amounts: bool,
) -> Detector {
    let core_profile = to_core_profile(profile);
    let mut detector = Detector::new(core_profile)
        .with_strict_only(strict)
        .with_hide_amounts(hide_amounts || matches!(core_profile, Profile::MaxPrivacy));
    if let Some(path) = rules_path {
        let cfg = RulesConfig::from_file(path).unwrap_or_else(|e| {
            eprintln!("Hata: {e}");
            std::process::exit(1);
        });
        detector = detector.with_custom_words(cfg.custom.banned_words);
    }
    detector
}

fn parse_rect(spec: &str) -> Result<Rect, String> {
    let parts: Vec<&str> = spec.split(',').collect();
    if parts.len() != 4 {
        return Err(format!("Gecersiz kutu '{spec}'. Ornek: --box 60,80,480,50"));
    }
    let p = |s: &str| {
        s.trim()
            .parse::<u32>()
            .map_err(|_| format!("Gecersiz sayi: '{s}'"))
    };
    Ok(Rect {
        x: p(parts[0])?,
        y: p(parts[1])?,
        width: p(parts[2])?,
        height: p(parts[3])?,
    })
}

fn parse_ellipse(spec: &str) -> Result<RedactionShape, String> {
    let parts: Vec<&str> = spec.split(',').collect();
    if parts.len() != 4 {
        return Err(format!(
            "Gecersiz yuvarlak '{spec}'. Ornek: --circle 200,150,80,40"
        ));
    }
    let p = |s: &str| {
        s.trim()
            .parse::<f32>()
            .map_err(|_| format!("Gecersiz sayi: '{s}'"))
    };
    Ok(RedactionShape::Ellipse {
        cx: p(parts[0])?,
        cy: p(parts[1])?,
        rx: p(parts[2])?,
        ry: p(parts[3])?,
    })
}

fn is_supported_image(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => matches!(ext.to_ascii_lowercase().as_str(), "png" | "jpg" | "jpeg"),
        None => false,
    }
}

fn redact_single_file(
    input: &Path,
    output: &Path,
    engine: CliOcrEngine,
    style: CliStyle,
    detector: &Detector,
    extra_shapes: &[RedactionShape],
    invert: bool,
) -> Result<(usize, Vec<String>), String> {
    let raw_vec = fs::read(input).map_err(|e| format!("{:?} okunamadi: {e}", input))?;
    let sensitive_buf = SensitiveBytes::new(raw_vec);

    let mut shapes: Vec<RedactionShape> = extra_shapes.to_vec();
    let mut summary_items: Vec<String> = Vec::new();

    if !invert && !matches!(engine, CliOcrEngine::None) {
        let lines = match engine {
            CliOcrEngine::Tesseract => {
                TesseractOcrEngine::default().recognize(sensitive_buf.as_slice())?
            }
            CliOcrEngine::Demo => DemoOcrEngine.recognize(sensitive_buf.as_slice())?,
            CliOcrEngine::None => Vec::new(),
        };

        for line in &lines {
            for f in &detector.scan(&line.text) {
                shapes.push(RedactionShape::Rect(line.bounds_for_span(f.start, f.end, 6)));
                summary_items.push(format!(
                    "{:?} ({:?}): {}",
                    f.category,
                    f.confidence,
                    f.masked_preview()
                ));
            }
        }
    }

    let mode = if invert {
        RedactionMode::KeepOnlySelected
    } else {
        RedactionMode::HideSelected
    };

    let clean_png = redact_shapes_and_zeroize(sensitive_buf, &shapes, mode, to_core_style(style))?;
    fs::write(output, clean_png).map_err(|e| format!("{:?} yazilamadi: {e}", output))?;
    Ok((shapes.len(), summary_items))
}

fn main() {
    let cli = Cli::parse();

    match cli.command {
        Commands::ScanText {
            text,
            profile,
            rules,
            hide_amounts,
            strict,
            show_raw,
        } => {
            let detector = build_detector(profile, rules.as_deref(), strict, hide_amounts);
            let findings = detector.scan(&text);

            if findings.is_empty() {
                println!("Temiz! Hicbir hassas veri bulunamadi.");
            } else {
                println!("{} hassas alan tespit edildi:", findings.len());
                for (i, f) in findings.iter().enumerate() {
                    let preview = if show_raw {
                        f.matched_text.clone()
                    } else {
                        f.masked_preview()
                    };
                    println!(
                        "  {}. [{:?} | {:?}] -> {}",
                        i + 1,
                        f.category,
                        f.confidence,
                        preview
                    );
                }
            }
        }
        Commands::Redact {
            input,
            output,
            engine,
            style,
            profile,
            rules,
            hide_amounts,
            invert,
            strict,
            boxes,
            circles,
        } => {
            let mut extra_shapes = Vec::new();
            for spec in &boxes {
                extra_shapes.push(RedactionShape::Rect(parse_rect(spec).unwrap_or_else(|e| {
                    eprintln!("Hata: {e}");
                    std::process::exit(1);
                })));
            }
            for spec in &circles {
                extra_shapes.push(parse_ellipse(spec).unwrap_or_else(|e| {
                    eprintln!("Hata: {e}");
                    std::process::exit(1);
                }));
            }

            let detector = build_detector(profile, rules.as_deref(), strict, hide_amounts);
            let (count, summary) = redact_single_file(
                &input,
                &output,
                engine,
                style,
                &detector,
                &extra_shapes,
                invert,
            )
            .unwrap_or_else(|e| {
                eprintln!("Hata: {e}");
                std::process::exit(1);
            });

            println!(
                "Tamamlandi! {} bolge islendi, EXIF temizlendi, ham goruntu RAM'den sifirlandi -> {:?}",
                count, output
            );
            for item in &summary {
                println!("  - {item}");
            }
        }
        Commands::RedactDir {
            input_dir,
            output_dir,
            engine,
            style,
            profile,
            rules,
            hide_amounts,
            strict,
        } => {
            fs::create_dir_all(&output_dir).unwrap_or_else(|e| {
                eprintln!("Cikti klasoru olusturulamadi: {e}");
                std::process::exit(1);
            });

            let detector = build_detector(profile, rules.as_deref(), strict, hide_amounts);
            let entries = fs::read_dir(&input_dir).unwrap_or_else(|e| {
                eprintln!("Klasor okunamadi ({:?}): {e}", input_dir);
                std::process::exit(1);
            });

            let mut processed = 0usize;
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() || !is_supported_image(&path) {
                    continue;
                }
                let stem = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("image");
                let out_path = output_dir.join(format!("{stem}_clean.png"));
                match redact_single_file(&path, &out_path, engine, style, &detector, &[], false) {
                    Ok((count, _)) => {
                        processed += 1;
                        println!("  [OK] {:?} -> {:?} ({} bolge)", path, out_path, count);
                    }
                    Err(e) => {
                        eprintln!("  [HATA] {:?}: {e}", path);
                    }
                }
            }
            println!("Toplu islem bitti: {} gorsel temizlendi.", processed);
        }
        Commands::GenerateDemo { output } => {
            let png = generate_demo_png().expect("demo png");
            fs::write(&output, png).expect("dosya yazilamadi");
            println!("Ornek test gorseli olusturuldu -> {:?}", output);
        }
    }
}
