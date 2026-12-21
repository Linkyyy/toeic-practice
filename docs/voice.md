# 听力录音与逐句定位

Part 1–4 的 302 道练习使用 190 段本地 MP3，共 800 条带起止时间的字幕。音频由 [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) 的英语合成音色在本地生成，属于模拟训练素材。人名、地名和缩写的发音可能有偏差。站点运行时无需下载模型或连接语音服务。

录音来源与题库一致，见根目录的 `manifest.json` 和 `licenses/ocean-LICENSE.txt`。合成使用 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 导出的 [Kokoro 模型](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models)，许可副本在 `licenses/voice-kokoro-APACHE-2.0.txt`。仓库只存储输出的录音和时间轴。

## 播放规则

- `public/listening/manifest.json` 的键为 `question.groupId || question.id`，值包括站内音频地址 `src` 和逐句数组 `lines`。每句有起止秒数 `start`、`end` 以及原文 `text` 和角色 `speaker`。
- Part 1 读四个选项，Part 2 先读问题再读三个选项。选项字母和句子对应同一个播放区间。两类题需要保持原始选项顺序。
- Part 3 和 4 每组三题共用一个文件。对话按角色和句子切开，独白按句子切开。时长按照实际输出的音频采样数累加，停顿不计入上一句的播放区间。
- 旁白、问题和选项采用多个英语音色。生成时会把时间、订单号等转换为口语读法，字幕保留题库文字。

## 校验与重建

网站的安装、构建、运行都不需要 Python。检查题库关联、字幕和时间轴时可用 Python 3.10 及以上版本，另加 `--decode` 会使用 FFmpeg 逐个解码，验证时长与每句是否有声。

```sh
python3 scripts/voice-check.py
python3 scripts/voice-check.py --decode
```

只有在修改听力题干、选项等内容后才需要重建音频。以下命令在仓库根目录执行，使用仓库外的临时目录，需 FFmpeg、Python 3.12、curl、tar 及 sha256sum。

```sh
work=$(mktemp -d)
python3 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install sherpa-onnx==1.12.40 numpy==2.5.5
model=kokoro-multi-lang-v1_0
curl -fL "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$model.tar.bz2" -o "$work/model.tar.bz2"
echo "60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4  $work/model.tar.bz2" | sha256sum -c -
tar -xjf "$work/model.tar.bz2" -C "$work"
"$work/venv/bin/python" scripts/voice-build.py "$work/$model" --cache "$work/cache" --jobs 2
python3 scripts/voice-check.py --decode
```

复用同一个模型和缓存目录可避免重复合成。切换模型、语速或采样率时请指定新的缓存目录。每次合成可能存在细微的时长变化，因此更新 MP3 时请同时更新清单。新增或删除题组后，还需核对生成脚本中的预期录音数以及孤立的旧 MP3。
