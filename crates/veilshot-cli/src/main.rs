//! VeilShot CLI — Otomatik OCR + Manuel Kutu/Yuvarlak + Ters Sansur (Spotlight) + Bakiye Gizleyici.

use clap::{Parser, Subcommand, ValueEnum};
use std::fs;
use std::path::PathBuf;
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
    /// Otomatik OCR + manuel kutu/yuvarlak + ters sansur (Spotlight) ile gorseli sansurler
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
        /// Para tutarlarini / bakiyeleri de gizle
        #[arg(long, default_value_t = false)]
        hide_amounts: bool,
        /// Ters Sansur (Spotlight): Sadece secili alanlari acik birak, geri kalani karart
        #[arg(long, default_value_t = false)]
        invert: bool,
        #[arg(long, default_value_t = false)]
        strict: bool,
        /// Manuel dikdortgen kutu (X,Y,W,H)
        #[arg(long = "box", value_name = "X,Y,W,H")]
        boxes: Vec<String>,
        /// Manuel yuvarlak/oval alan (MerkezX,MerkezY,YaricapX,YaricapY)
        #[arg(long = "circle", value_name = "CX,CY,RX,RY")]
        circles: Vec<String>,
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
    rules_path: Option<PathBuf>,
    strict: bool,
    hide_amounts: bool,
) -> Detector {
    let core_profile = to_core_profile(profile);
    let mut detector = Detector::new(core_profile)
        .with_strict_only(strict)
        .with_hide_amounts(hide_amounts || matches!(core_profile, Profile::MaxPrivacy));
    if let Some(path) = rules_path {
        let cfg = RulesConfig::from_file(&path).unwrap_or_else(|e| {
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
            let detector = build_detector(profile, rules, strict, hide_amounts);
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
            let raw_vec = fs::read(&input).unwrap_or_else(|e| {
                eprintln!("Hata: {:?} okunamadi: {e}", input);
                std::process::exit(1);
            });
            let sensitive_buf = SensitiveBytes::new(raw_vec);

            let mut shapes: Vec<RedactionShape> = Vec::new();
            let mut summary_items: Vec<String> = Vec::new();

            for spec in &boxes {
                let r = parse_rect(spec).unwrap_or_else(|e| {
                    eprintln!("Hata: {e}");
                    std::process::exit(1);
                });
                shapes.push(RedactionShape::Rect(r));
            }
            for spec in &circles {
                let e = parse_ellipse(spec).unwrap_or_else(|err| {
                    eprintln!("Hata: {err}");
                    std::process::exit(1);
                });
                shapes.push(e);
            }

            // Ters sansur degilse ve OCR kapatilmadiysa otomatik OCR'i da ekle
            if !invert && !matches!(engine, CliOcrEngine::None) {
                let lines = match engine {
                    CliOcrEngine::Tesseract => {
                        TesseractOcrEngine::default().recognize(sensitive_buf.as_slice())
                    }
                    CliOcrEngine::Demo => DemoOcrEngine.recognize(sensitive_buf.as_slice()),
                    CliOcrEngine::None => Ok(Vec::new()),
                }
                .unwrap_or_else(|e| {
                    eprintln!("OCR hatasi: {e}");
                    std::process::exit(1);
                });

                let detector = build_detector(profile, rules, strict, hide_amounts);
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

            let clean_png =
                redact_shapes_and_zeroize(sensitive_buf, &shapes, mode, to_core_style(style))
                    .unwrap_or_else(|e| {
                        eprintln!("Sansurleme hatasi: {e}");
                        std::process::exit(1);
                    });

            fs::write(&output, clean_png).unwrap_or_else(|e| {
                eprintln!("Hata: {:?} yazilamadi: {e}", output);
                std::process::exit(1);
            });

            println!(
                "Tamamlandi! {} bolge islendi ({:?}), EXIF temizlendi, ham goruntu RAM'den sifirlandi -> {:?}",
                shapes.len(),
                mode,
                output
            );
            for item in &summary_items {
                println!("  - {item}");
            }
        }
        Commands::GenerateDemo { output } => {
            let png = generate_demo_png().expect("demo png");
            fs::write(&output, png).expect("dosya yazilamadi");
            println!("Ornek test gorseli olusturuldu -> {:?}", output);
        }
    }
}
