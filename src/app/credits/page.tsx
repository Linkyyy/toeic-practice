import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Headphones,
  Image as ImageIcon,
  Languages,
} from "lucide-react";
import manifest from "../../../manifest.json";
import pictures from "../../../data/ocean-part-1.json";
import "./credits.css";

export const metadata: Metadata = {
  title: "题库来源与许可 · TOEIC Practice",
  description: "模拟练习、图片、合成语音及英汉词典的出处与许可说明。",
};

const sources = [
  { key: "ocean", name: "托业题海 · 简体中文版", description: "听力与阅读专项练习、中文解析及听力原文" },
  { key: "reading", name: "TOEIC Practice", description: "六套阅读模拟卷及英文解析" },
  { key: "quest", name: "TOEIC Quest", description: "商务词汇练习、提示和解析" },
] as const;

function SourceLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight aria-hidden size={14} />
    </a>
  );
}

function Notice({ file, name = "许可原文" }: { file: string; name?: string }) {
  // The file names are static site metadata, never request parameters.
  const text = readFileSync(join(process.cwd(), "licenses", file), "utf8");
  return (
    <details>
      <summary>
        <ChevronDown size={15} aria-hidden />
        {name}
      </summary>
      <pre lang="en">{text}</pre>
    </details>
  );
}

export default function Credits() {
  const photos = pictures.filter((q) => q.imageSource && q.imageCredit);
  return (
    <main className="credits">
      <Link href="/" className="credits-back">
        <ArrowLeft size={17} aria-hidden />
        返回练习
      </Link>
      <h1>题库来源与许可</h1>
      <p>
        这里的 {manifest.records.toLocaleString("zh-CN")} 道题均供模拟练习。TOEIC 是 ETS
        的注册商标，本站独立运营，未经 ETS 背书。模拟成绩仅供学习参考。
      </p>
      <section className="panel">
        <h2>
          <BookOpen size={19} aria-hidden />
          练习题库
        </h2>
        {sources.map(({ key, name, description }) => {
          const source = manifest.sources[key];
          return (
            <article key={key}>
              <div className="credits-row">
                <h3>
                  <SourceLink href={source.snapshot}>{name}</SourceLink>
                </h3>
                <span>{source.records.toLocaleString("zh-CN")} 题</span>
              </div>
              <p>{description}。</p>
              <Notice
                file={source.licenseFile.replace("licenses/", "")}
                name={source.license + " 许可原文"}
              />
            </article>
          );
        })}
        <p className="credits-note">
          本站统一了题目格式、题号和共用材料分组。托业题海中标记为用户整理的第三方题目未收录。上方许可来自各项目仓库，图片和语音另见下文。
        </p>
      </section>
      <section className="panel">
        <h2>
          <Languages size={19} aria-hidden />
          英汉查词
        </h2>
        <p>
          查词功能使用{" "}
          <SourceLink href="https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a">
            ECDICT
          </SourceLink>{" "}
          中与本题库相关的词条。
        </p>
        <Notice file="ECDICT.txt" name="MIT 许可原文" />
      </section>
      <section className="panel">
        <h2>
          <Headphones size={19} aria-hidden />
          听力录音
        </h2>
        <p>
          根据托业题海原文，通过{" "}
          <SourceLink href="https://github.com/k2-fsa/sherpa-onnx">sherpa-onnx</SourceLink> 和{" "}
          <SourceLink href="https://huggingface.co/hexgrad/Kokoro-82M">Kokoro-82M</SourceLink>{" "}
          合成英语录音。人名、地名和缩写可能存在发音偏差。
        </p>
        <Notice file="voice-kokoro-APACHE-2.0.txt" name="Kokoro 模型 Apache 2.0 许可原文" />
      </section>
      <section className="panel">
        <h2>
          <ImageIcon size={19} aria-hidden />
          Part 1 图片
        </h2>
        <p>
          托业题海提供了 {pictures.length - photos.length} 张由 OpenAI 生成的场景图和 {photos.length} 张按{" "}
          <SourceLink href="https://www.pexels.com/legal-pages/license/">Pexels 许可</SourceLink>{" "}
          使用的照片。感谢以下摄影者。
        </p>
        <ul>
          {photos.map((photo) => (
            <li key={photo.id}>
              <SourceLink href={photo.imageSource!}>{photo.imageCredit!}</SourceLink>
            </li>
          ))}
        </ul>
        <Notice file="ocean-image-attribution.md" name="图片来源与署名原文" />
      </section>
    </main>
  );
}
