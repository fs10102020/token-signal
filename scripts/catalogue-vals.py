"""Extract Vals.ai benchmark payloads and build reviewed Token Signal score maps.

Supports offline reproducible extraction from saved HTML/JSON files (--input-dir)
and live extraction from vals.ai (--live, optionally saving with --save-dir).
Runs as a dry run by default (writing --preview when requested); pass --write
to update data/vals-catalogue.json and data/meta.json (or an isolated --out-dir).
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import html as html_lib
import json
import math
import pathlib
import re
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parents[1]
VALS_ORIGIN = 'https://www.vals.ai'
MIN_BENCHMARK_MODELS = 20
USER_AGENT = 'Mozilla/5.0 (compatible; TokenSignal-ValsExtractor/1.0)'
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')

# Deterministic canonical provider ranking when multiple provider entries exist
# for the same model suffix in tasks.overall (first-party before cloud/routers).
PROVIDER_PREFIX_PRIORITY = (
    'anthropic',
    'openai',
    'google',
    'deepseek',
    'zai',
    'kimi',
    'meta',
    'minimax',
    'xiaomi',
    'alibaba',
    'tencent',
    'grok',
    'thinkingmachines',
    'mistralai',
    'stepfun',
    'reflection',
    'inception',
    'amazon',
    'bedrock',
    'vertex',
    'azure',
    'fireworks',
    'together',
    'baseten',
    'openrouter',
)


@dataclass(frozen=True)
class BenchmarkSpec:
  slug: str
  benchmark_id: str
  map_key: str
  label: str
  short: str
  version: str
  kind: str
  metric: str

  @property
  def url(self) -> str:
    return f'{VALS_ORIGIN}/benchmarks/{self.slug}'


BENCHMARKS: tuple[BenchmarkSpec, ...] = (
    BenchmarkSpec(
        slug='vals_index',
        benchmark_id='vals-index-2.2',
        map_key='valsIndexV22',
        label='Vals Index v2.2',
        short='Vals v2.2',
        version='2.2',
        kind='intelligence',
        metric='Accuracy %',
    ),
    BenchmarkSpec(
        slug='vibe-code-v1-1-1',
        benchmark_id='vals-vibe-code-1.1.1',
        map_key='valsVibeCodeV111',
        label='Vibe Code Bench v1.1.1',
        short='Vibe Code v1.1.1',
        version='1.1.1',
        kind='coding',
        metric='Accuracy %',
    ),
    BenchmarkSpec(
        slug='terminal-bench-4',
        benchmark_id='vals-terminal-bench-4',
        map_key='valsTerminalBench4',
        label='Terminal-Bench 4.0 (Vals.ai)',
        short='TB 4.0 (Vals)',
        version='4.0',
        kind='agentic',
        metric='Accuracy %',
    ),
)

# Vals.ai href slugs (/models/<href_slug>) that differ from key.replace('/', '_').
VALS_HREF_ALIASES: dict[str, str] = {
    'google/cobalt-c-high-1p00': 'google_gemini-4-neon',
    'alibaba/qwen3.8-max-internal': 'alibaba_qwen3.8-max-0902',
    'thinkingmachines/inkling-mini-1117': 'thinkingmachines_inkling-2-mini',
}

# Verified display names from Vals.ai constants/SSR tables as offline fallback
# when an HTML file is absent or a key is missing from a specific board.
VALS_DISPLAY_NAMES: dict[str, str] = {
    'alibaba/qwen3.8-max': 'Qwen 3.8 Max',
    'alibaba/qwen3.8-max-internal': 'Qwen 3.8 Max 0902',
    'alibaba/qwen4-max': 'Qwen 4 Max',
    'amazon/ergo-1.0': 'Ergo 1.0',
    'anthropic/claude-fable-5': 'Claude Fable 5',
    'anthropic/claude-fable-5-1': 'Claude Fable 5.1',
    'anthropic/claude-fable-5-2': 'Claude Fable 5.2',
    'anthropic/claude-haiku-5-5': 'Claude Haiku 5.5',
    'anthropic/claude-opus-4-8': 'Claude Opus 4.8',
    'anthropic/claude-opus-5': 'Claude Opus 5',
    'anthropic/claude-opus-5-5': 'Claude Opus 5.5',
    'anthropic/claude-sonnet-5': 'Claude Sonnet 5',
    'anthropic/claude-sonnet-5-5': 'Claude Sonnet 5.5',
    'baseten/nemotron-3.5-super-vl-120b-a12b': 'Nemotron 3.5 Super VL',
    'deepseek/deepseek-v4-flash-0731': 'DeepSeek V4 Flash 0731',
    'deepseek/deepseek-v4-pro': 'DeepSeek V4',
    'deepseek/deepseek-v4-pro-0813': 'DeepSeek V4 Pro 0813',
    'deepseek/deepseek-v4.1-flash': 'DeepSeek V4.1 Flash',
    'deepseek/deepseek-v4.1-flash-1017': 'DeepSeek V4.1 Flash 1017',
    'fireworks/ember-1': 'Ember-1',
    'google/cobalt-c-high-1p00': 'Gemini 4 Neon',
    'google/gemini-3.1-pro-preview': 'Gemini 3.1 Pro Preview (02/26)',
    'google/gemini-3.5-flash': 'Gemini 3.5 Flash',
    'google/gemini-3.7-flash': 'Gemini 3.7 Flash',
    'google/gemini-3.8-flash': 'Gemini 3.8 Flash',
    'google/gemini-4-argon': 'Gemini 4 Argon',
    'google/gemini-4-carbon': 'Gemini 4 Carbon',
    'google/gemini-4-hydrogen': 'Gemini 4 Hydrogen',
    'grok/grok-4.5': 'Grok 4.5',
    'grok/grok-4.6': 'Grok 4.6',
    'grok/grok-4.7': 'Grok 4.7',
    'inception/mercury-2.5': 'Mercury 2.5',
    'inception/mercury-3': 'Mercury 3',
    'kimi/kimi-k3': 'Kimi K3',
    'kimi/kimi-k3.1-pro': 'Kimi K3.1 Pro',
    'meta/muse-ember': 'Muse Ember',
    'meta/muse-spark-open': 'Muse Spark Open',
    'meta/muse-wonder': 'Wonder',
    'meta/muse-wonder-full': 'Wonder Full',
    'meta/muse_spark_1_2': 'Muse Spark 1.2',
    'meta/muse_spark_1_3': 'Muse Spark 1.3',
    'meta/muse_spark_1_3_max': 'Muse Spark 1.3 Max',
    'minimax/MiniMax-M3': 'MiniMax-M3',
    'minimax/MiniMax-M3.1-flash': 'MiniMax-M3.1-Flash',
    'minimax/MiniMax-M4': 'MiniMax-M4',
    'mistralai/mistral-large-4': 'Mistral Large 4 Preview',
    'mistralai/mistral-large-4-oss': 'Mistral Large 4',
    'openai/gpt-5.4-mini-2026-03-17': 'GPT 5.4 Mini',
    'openai/gpt-5.6-luna': 'GPT-5.6 Luna',
    'openai/gpt-5.6-sol': 'GPT-5.6 Sol',
    'openai/gpt-5.6-terra': 'GPT-5.6 Terra',
    'openai/gpt-6-astra': 'GPT-6 Astra',
    'openai/gpt-6-luna': 'GPT-6 Luna',
    'openai/gpt-6-sol': 'GPT-6 Sol',
    'openai/gpt-6.1-sol': 'GPT-6.1 Sol',
    'openai/gpt-6.1-terra': 'GPT-6.1 Terra',
    'openai/gpt-6.2-astra': 'GPT-6.2 Astra',
    'openai/gpt-6.2-sol': 'GPT-6.2 Sol',
    'reflection/Beam-1.0': 'Beam 1.0',
    'stepfun/step-5-preview': 'Step 5 Preview',
    'tencent/hy4': 'Hy4',
    'tencent/hy4-flash': 'Hy4 Flash',
    'tencent/hy4-preview': 'Hy4 Preview',
    'thinkingmachines/inkling': 'Inkling',
    'thinkingmachines/inkling-2-small': 'Inkling 2 Small',
    'thinkingmachines/inkling-mini-1117': 'Inkling 2 Mini',
    'thinkingmachines/inkling-small': 'Inkling Small',
    'xiaomi/mimo-v2.5-pro': 'MiMo V2.5 Pro',
    'xiaomi/mimo-v2.6-flash': 'MiMo V2.6 Flash',
    'xiaomi/mimo-v2.6-pro': 'MiMo V2.6 Pro',
    'zai/glm-5.3': 'GLM 5.3',
    'zai/glm-5.3-flash': 'GLM 5.3 Flash',
}


@dataclass(frozen=True)
class ModelMapping:
  keys: tuple[str, ...]
  match: str  # 'exact' | 'alias' | 'unmatched'
  note: str


# Explicit audited mapping for all 97 unique p.model identifiers in
# Fei-Craft/real-api-pricing@e525d84760f85eb3008184eb251a4663321d9f0a.
# Never fuzzy-matches across model families, versions, or speed/preview tiers.
VALS_MODEL_MAP: dict[str, ModelMapping] = {
    'claude-fable-5': ModelMapping(
        keys=('anthropic/claude-fable-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-fable-5.',
    ),
    'claude-fable-5.1': ModelMapping(
        keys=('anthropic/claude-fable-5-1',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-fable-5-1.',
    ),
    'claude-fable-5.2': ModelMapping(
        keys=('anthropic/claude-fable-5-2',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-fable-5-2.',
    ),
    'claude-haiku-5.5': ModelMapping(
        keys=('anthropic/claude-haiku-5-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-haiku-5-5.',
    ),
    'claude-opus-4.8': ModelMapping(
        keys=('anthropic/claude-opus-4-8',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-opus-4-8.',
    ),
    'claude-opus-5': ModelMapping(
        keys=('anthropic/claude-opus-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-opus-5.',
    ),
    'claude-opus-5.5': ModelMapping(
        keys=('anthropic/claude-opus-5-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-opus-5-5.',
    ),
    'claude-sonnet-5': ModelMapping(
        keys=('anthropic/claude-sonnet-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-sonnet-5.',
    ),
    'claude-sonnet-5.5': ModelMapping(
        keys=('anthropic/claude-sonnet-5-5',),
        match='exact',
        note='Exact match to Vals.ai key anthropic/claude-sonnet-5-5.',
    ),
    'composer-2.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Cursor Composer 2.5.',
    ),
    'deepseek-v4-flash': ModelMapping(
        keys=('deepseek/deepseek-v4-flash-0731',),
        match='alias',
        note='Undated Token Signal model tracks DeepSeek V4 Flash 0731 (2026-07-31), mapped to Vals.ai dated key deepseek/deepseek-v4-flash-0731.',
    ),
    'deepseek-v4-flash-fast': ModelMapping(
        keys=(),
        match='unmatched',
        note='Fast service-tier mode is not substituted for DeepSeek V4 Flash 0731 without a separate Vals.ai benchmark run.',
    ),
    'deepseek-v4-flash-vision-exp': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for DeepSeek V4 Flash Vision Experimental.',
    ),
    'deepseek-v4-pro': ModelMapping(
        keys=('deepseek/deepseek-v4-pro-0813',),
        match='alias',
        note='Token Signal deepseek-v4-pro tracks DeepSeek V4 Pro 0813 (2026-08-13), mapped to Vals.ai dated key deepseek/deepseek-v4-pro-0813 rather than deepseek/deepseek-v4-pro (the earlier 2026-04-23 DeepSeek V4 release).',
    ),
    'deepseek-v4.1-flash': ModelMapping(
        keys=('deepseek/deepseek-v4.1-flash-1017',),
        match='alias',
        note='Token Signal deepseek-v4.1-flash tracks DeepSeek V4.1 Flash 1017 (2026-10-17), mapped to Vals.ai dated key deepseek/deepseek-v4.1-flash-1017 rather than the older 2026-09-10 deepseek/deepseek-v4.1-flash release.',
    ),
    'deepseek-v4.1-flash-eco': ModelMapping(
        keys=(),
        match='unmatched',
        note='Eco service-tier mode is not substituted for DeepSeek V4.1 Flash without a separate Vals.ai benchmark run.',
    ),
    'deepseek-v4.1-flash-fast': ModelMapping(
        keys=(),
        match='unmatched',
        note='Fast service-tier mode is not substituted for DeepSeek V4.1 Flash without a separate Vals.ai benchmark run.',
    ),
    'deepseek-v4.1-flash-ultrafast': ModelMapping(
        keys=(),
        match='unmatched',
        note='UltraFast service-tier mode is not substituted for DeepSeek V4.1 Flash without a separate Vals.ai benchmark run.',
    ),
    'gemini-3.6-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Gemini 3.6 Flash on these boards.',
    ),
    'gemini-3.7-flash': ModelMapping(
        keys=('google/gemini-3.7-flash',),
        match='exact',
        note='Exact match to Vals.ai key google/gemini-3.7-flash (evaluated at high reasoning effort).',
    ),
    'gemini-3.8-flash': ModelMapping(
        keys=('google/gemini-3.8-flash',),
        match='exact',
        note='Exact match to Vals.ai key google/gemini-3.8-flash.',
    ),
    'gemini-4-argon': ModelMapping(
        keys=('google/gemini-4-argon',),
        match='exact',
        note='Exact match to Vals.ai key google/gemini-4-argon.',
    ),
    'gemini-4-argon-contributor': ModelMapping(
        keys=('google/gemini-4-argon',),
        match='alias',
        note='Contributor data-sharing/pricing tier mapped to base model google/gemini-4-argon; equivalence and effort are inferred.',
    ),
    'gemini-4-carbon': ModelMapping(
        keys=('google/gemini-4-carbon',),
        match='exact',
        note='Exact match to Vals.ai key google/gemini-4-carbon.',
    ),
    'gemini-4-hydrogen': ModelMapping(
        keys=('google/gemini-4-hydrogen',),
        match='exact',
        note='Exact match to Vals.ai key google/gemini-4-hydrogen.',
    ),
    'gemini-4-neon': ModelMapping(
        keys=('google/cobalt-c-high-1p00',),
        match='exact',
        note='Exact match to Gemini 4 Neon: Vals.ai stores this model under internal key google/cobalt-c-high-1p00 and publishes it as "Gemini 4 Neon" (/models/google_gemini-4-neon, released 2026-11-18).',
    ),
    'glm-5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for GLM-5 on these boards.',
    ),
    'glm-5.1': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for GLM-5.1 on these boards.',
    ),
    'glm-5.2': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for GLM-5.2 on these boards.',
    ),
    'glm-5.2-fast': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for GLM-5.2 or GLM-5.2 Fast on these boards.',
    ),
    'glm-5.3': ModelMapping(
        keys=('zai/glm-5.3',),
        match='exact',
        note='Exact match to Vals.ai key zai/glm-5.3.',
    ),
    'glm-5.3-flash': ModelMapping(
        keys=('zai/glm-5.3-flash',),
        match='exact',
        note='Exact match to Vals.ai key zai/glm-5.3-flash.',
    ),
    'glm-5.3-flashx': ModelMapping(
        keys=(),
        match='unmatched',
        note='GLM-5.3 FlashX is a distinct variant not published on these Vals.ai boards; GLM-5.3 Flash is not substituted.',
    ),
    'gpt-5.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for GPT-5.5 on these boards.',
    ),
    'gpt-5.6-luna': ModelMapping(
        keys=('openai/gpt-5.6-luna',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-5.6-luna.',
    ),
    'gpt-5.6-sol': ModelMapping(
        keys=('openai/gpt-5.6-sol',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-5.6-sol.',
    ),
    'gpt-5.6-terra': ModelMapping(
        keys=('openai/gpt-5.6-terra',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-5.6-terra.',
    ),
    'gpt-6-astra': ModelMapping(
        keys=('openai/gpt-6-astra',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6-astra.',
    ),
    'gpt-6-luna': ModelMapping(
        keys=('openai/gpt-6-luna',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6-luna.',
    ),
    'gpt-6-sol': ModelMapping(
        keys=('openai/gpt-6-sol',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6-sol.',
    ),
    'gpt-6.1-sol': ModelMapping(
        keys=('openai/gpt-6.1-sol',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6.1-sol.',
    ),
    'gpt-6.2-astra': ModelMapping(
        keys=('openai/gpt-6.2-astra',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6.2-astra.',
    ),
    'gpt-6.2-sol': ModelMapping(
        keys=('openai/gpt-6.2-sol',),
        match='exact',
        note='Exact match to Vals.ai key openai/gpt-6.2-sol.',
    ),
    'grok-4.5': ModelMapping(
        keys=('grok/grok-4.5',),
        match='exact',
        note='Exact match to Vals.ai key grok/grok-4.5.',
    ),
    'grok-4.6': ModelMapping(
        keys=('grok/grok-4.6',),
        match='exact',
        note='Exact match to Vals.ai key grok/grok-4.6.',
    ),
    'grok-4.7': ModelMapping(
        keys=('grok/grok-4.7',),
        match='exact',
        note='Exact match to Vals.ai key grok/grok-4.7.',
    ),
    'hy3': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Tencent Hy3 on these boards.',
    ),
    'hy4': ModelMapping(
        keys=('tencent/hy4',),
        match='exact',
        note='Exact match to Vals.ai key tencent/hy4.',
    ),
    'hy4-flash': ModelMapping(
        keys=('tencent/hy4-flash',),
        match='exact',
        note='Exact match to Vals.ai key tencent/hy4-flash.',
    ),
    'hy4-preview': ModelMapping(
        keys=('tencent/hy4-preview',),
        match='exact',
        note='Exact match to Vals.ai key tencent/hy4-preview.',
    ),
    'inkling': ModelMapping(
        keys=('thinkingmachines/inkling',),
        match='exact',
        note='Exact match to Vals.ai key thinkingmachines/inkling.',
    ),
    'inkling-small': ModelMapping(
        keys=('thinkingmachines/inkling-small',),
        match='exact',
        note='Exact match to Vals.ai key thinkingmachines/inkling-small.',
    ),
    'kimi-k2.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Kimi K2.5 on these boards.',
    ),
    'kimi-k2.6': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Kimi K2.6 on these boards.',
    ),
    'kimi-k2.7-code': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Kimi K2.7 Code on these boards.',
    ),
    'kimi-k2.7-code-highspeed': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Kimi K2.7 Code or its High-Speed tier on these boards.',
    ),
    'kimi-k2.8': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Kimi K2.8 on these boards.',
    ),
    'kimi-k3': ModelMapping(
        keys=('kimi/kimi-k3',),
        match='exact',
        note='Exact match to Vals.ai key kimi/kimi-k3.',
    ),
    'kimi-k3.1-pro': ModelMapping(
        keys=('kimi/kimi-k3.1-pro',),
        match='exact',
        note='Exact match to Vals.ai key kimi/kimi-k3.1-pro.',
    ),
    'kimi-k3.1-pro-highspeed': ModelMapping(
        keys=(),
        match='unmatched',
        note='High-speed service tier is not substituted for Kimi K3.1 Pro without a separate Vals.ai benchmark run.',
    ),
    'ling-3.1-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Ling 3.1 Flash on these boards.',
    ),
    'ling-3.1-flash-1019': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Ling 3.1 Flash 1019 on these boards.',
    ),
    'longcat-2.0': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for LongCat 2.0 on these boards.',
    ),
    'longcat-2.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for LongCat 2.5 on these boards.',
    ),
    'mimo-v2.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for MiMo-V2.5 on these boards.',
    ),
    'mimo-v2.5-pro': ModelMapping(
        keys=('xiaomi/mimo-v2.5-pro',),
        match='exact',
        note='Exact match to Vals.ai key xiaomi/mimo-v2.5-pro.',
    ),
    'mimo-v2.6-flash': ModelMapping(
        keys=('xiaomi/mimo-v2.6-flash',),
        match='exact',
        note='Exact match to Vals.ai key xiaomi/mimo-v2.6-flash.',
    ),
    'mimo-v2.6-pro': ModelMapping(
        keys=('xiaomi/mimo-v2.6-pro',),
        match='exact',
        note='Exact match to Vals.ai key xiaomi/mimo-v2.6-pro.',
    ),
    'mimo-v2.6-pro-ultraspeed': ModelMapping(
        keys=(),
        match='unmatched',
        note='UltraSpeed service tier is not substituted for MiMo-V2.6-Pro without a separate Vals.ai benchmark run.',
    ),
    'minimax-m2.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for MiniMax-M2.5 on these boards.',
    ),
    'minimax-m2.7': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for MiniMax-M2.7 on these boards.',
    ),
    'minimax-m3': ModelMapping(
        keys=('minimax/MiniMax-M3',),
        match='exact',
        note='Exact match to Vals.ai key minimax/MiniMax-M3.',
    ),
    'minimax-m3.1-flash': ModelMapping(
        keys=('minimax/MiniMax-M3.1-flash',),
        match='exact',
        note='Exact match to Vals.ai key minimax/MiniMax-M3.1-flash.',
    ),
    'minimax-m3.1-flash-preview': ModelMapping(
        keys=(),
        match='unmatched',
        note='Preview variant is not substituted for released MiniMax-M3.1-Flash without a separate Vals.ai benchmark run.',
    ),
    'mistral-medium-3.5': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Mistral Medium 3.5 on these boards.',
    ),
    'muse-ember': ModelMapping(
        keys=('meta/muse-ember',),
        match='exact',
        note='Exact match to Vals.ai key meta/muse-ember.',
    ),
    'muse-spark-1.2': ModelMapping(
        keys=('meta/muse_spark_1_2',),
        match='exact',
        note='Exact match to Vals.ai key meta/muse_spark_1_2 (Muse Spark 1.2).',
    ),
    'muse-spark-1.2-contributor': ModelMapping(
        keys=('meta/muse_spark_1_2',),
        match='alias',
        note='Contributor data-sharing/pricing tier mapped to base model meta/muse_spark_1_2; equivalence and effort are inferred.',
    ),
    'muse-spark-1.3': ModelMapping(
        keys=('meta/muse_spark_1_3',),
        match='exact',
        note='Exact match to Vals.ai key meta/muse_spark_1_3 (Muse Spark 1.3 at xhigh effort; distinct from the separate meta/muse_spark_1_3_max entry).',
    ),
    'muse-spark-1.3-contributor': ModelMapping(
        keys=('meta/muse_spark_1_3',),
        match='alias',
        note='Contributor data-sharing/pricing tier mapped to base model meta/muse_spark_1_3 (xhigh); equivalence and effort are inferred.',
    ),
    'muse-wonder': ModelMapping(
        keys=('meta/muse-wonder',),
        match='exact',
        note='Exact match to Vals.ai key meta/muse-wonder (Wonder; distinct from meta/muse-wonder-full).',
    ),
    'nemotron-3-ultra': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Nemotron 3 Ultra 550B (Vals.ai lists Nemotron 3.5 Super VL 120B, a different model/version).',
    ),
    'qwen3.6-max-preview': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.6 Max Preview on these boards.',
    ),
    'qwen3.6-plus': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.6 Plus on these boards.',
    ),
    'qwen3.7-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.7 Flash on these boards.',
    ),
    'qwen3.7-max': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.7 Max on these boards.',
    ),
    'qwen3.7-plus': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.7 Plus on these boards.',
    ),
    'qwen3.8-27b': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.8 27B on these boards.',
    ),
    'qwen3.8-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.8 Flash on these boards.',
    ),
    'qwen3.8-max': ModelMapping(
        keys=('alibaba/qwen3.8-max',),
        match='exact',
        note='Exact match to Vals.ai key alibaba/qwen3.8-max (2026-08-03 release).',
    ),
    'qwen3.8-max-0902': ModelMapping(
        keys=('alibaba/qwen3.8-max-internal',),
        match='exact',
        note='Exact match to Qwen 3.8 Max 0902: Vals.ai stores this model under key alibaba/qwen3.8-max-internal and publishes it as "Qwen 3.8 Max 0902" (/models/alibaba_qwen3.8-max-0902, released 2026-09-02).',
    ),
    'qwen3.8-omni-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Qwen3.8 Omni Flash on these boards.',
    ),
    'qwen4-max': ModelMapping(
        keys=('alibaba/qwen4-max',),
        match='exact',
        note='Exact match to Vals.ai key alibaba/qwen4-max.',
    ),
    'step-3.5-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Step 3.5 Flash on these boards.',
    ),
    'step-3.7-flash': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Step 3.7 Flash on these boards.',
    ),
    'step-5': ModelMapping(
        keys=(),
        match='unmatched',
        note='GA Step 5 is not substituted with Vals.ai stepfun/step-5-preview (2026-09-28; Step 5 and Step 5 Preview are distinct releases with different scores).',
    ),
    'swe-2': ModelMapping(
        keys=(),
        match='unmatched',
        note='No published Vals.ai benchmark entry for Cognition SWE-2 on these boards.',
    ),
}


def sha256_bytes(raw: bytes) -> str:
  return hashlib.sha256(raw).hexdigest()


def is_finite_number(value: Any) -> bool:
  return (
      isinstance(value, (int, float))
      and not isinstance(value, bool)
      and math.isfinite(float(value))
  )


def validate_iso_date(value: Any, context: str) -> str:
  if not isinstance(value, str) or not DATE_RE.match(value):
    raise ValueError(f'{context}: missing or invalid YYYY-MM-DD date {value!r}')
  try:
    datetime.date.fromisoformat(value)
  except ValueError as exc:
    raise ValueError(f'{context}: invalid calendar date {value!r}') from exc
  return value


def extract_benchmark_view_url(html_text: str, slug: str) -> str:
  """Extract the Astro island benchmarkViewUrl asset path from a Vals.ai HTML page."""
  for match in re.finditer(r'props="([^"]*benchmarkViewUrl[^"]*)"', html_text):
    try:
      props = json.loads(html_lib.unescape(match.group(1)))
    except ValueError:
      continue
    val = props.get('benchmarkViewUrl')
    if (
        isinstance(val, list)
        and len(val) >= 2
        and isinstance(val[1], str)
        and val[1].strip()
    ):
      return val[1].strip()
    if isinstance(val, str) and val.strip():
      return val.strip()

  unescaped = html_lib.unescape(html_text)
  fallback = re.search(
      r'"benchmarkViewUrl"\s*:\s*\[\s*\d+\s*,\s*"([^"]+)"', unescaped
  )
  if fallback:
    return fallback.group(1).strip()

  raise ValueError(
      f'{slug}: could not extract benchmarkViewUrl from benchmark HTML'
  )


def extract_accessibility_labels(html_text: str) -> dict[str, str]:
  """Parse /models/<slug> -> human label mappings from the SSR accessibility table."""
  labels: dict[str, str] = {}
  table_match = re.search(
      r'id=["\']benchmark-accessibility-table["\'][^>]*>.*?</table>',
      html_text,
      re.S,
  )
  if not table_match:
    return labels
  for href_slug, label in re.findall(
      r'<a\s+href="/models/([^"]+)"[^>]*>\s*([^<]+?)\s*</a>',
      table_match.group(0),
      re.S,
  ):
    labels[href_slug.strip()] = html_lib.unescape(label.strip())
  return labels


def resolve_human_label(vals_key: str, html_labels: dict[str, str]) -> str:
  """Resolve human-readable model label from SSR table, explicit map, or key."""
  underscored = vals_key.replace('/', '_')
  if underscored in html_labels:
    return html_labels[underscored]
  alias_href = VALS_HREF_ALIASES.get(vals_key)
  if alias_href and alias_href in html_labels:
    return html_labels[alias_href]
  if vals_key in VALS_DISPLAY_NAMES:
    return VALS_DISPLAY_NAMES[vals_key]
  return vals_key.split('/', 1)[-1]


def fetch_bytes(url: str) -> bytes:
  request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
  with urllib.request.urlopen(request, timeout=30) as response:
    status = getattr(response, 'status', 200)
    if status != 200:
      raise ValueError(f'HTTP {status} fetching {url}')
    return response.read()


def resolve_offline_json_path(
    input_dir: pathlib.Path, spec: BenchmarkSpec, json_asset_path: str | None
) -> pathlib.Path:
  """Find the benchmark JSON file inside input_dir deterministically."""
  candidates: list[pathlib.Path] = [
      input_dir / f'{spec.slug}.json',
      input_dir / f'{spec.slug}.benchmark_view.json',
  ]
  if json_asset_path:
    asset_name = pathlib.Path(urllib.parse.urlparse(json_asset_path).path).name
    if asset_name:
      candidates.insert(1, input_dir / asset_name)

  for candidate in candidates:
    if candidate.is_file():
      return candidate

  norm_id = spec.slug.replace('-', '_')
  glob_patterns = [
      f'benchmark_view_{norm_id}*.json',
      f'benchmark_view_{spec.slug}*.json',
  ]
  if 'vibe_code' in norm_id:
    glob_patterns.append('benchmark_view_vibe_code_bench_*.json')

  matches: list[pathlib.Path] = []
  for pattern in glob_patterns:
    for hit in sorted(input_dir.glob(pattern)):
      if hit not in matches and hit.is_file():
        matches.append(hit)
  if len(matches) == 1:
    return matches[0]
  if len(matches) > 1:
    names = ', '.join(p.name for p in matches)
    raise ValueError(
        f'{spec.slug}: ambiguous benchmark_view JSON files in {input_dir}: {names}'
    )
  raise FileNotFoundError(
      f'{spec.slug}: no saved JSON found in {input_dir} (checked {spec.slug}.json, {spec.slug}.benchmark_view.json, and benchmark_view_*.json)'
  )


def load_offline_benchmark(
    input_dir: pathlib.Path, spec: BenchmarkSpec
) -> tuple[bytes, bytes | None, str, dict[str, str]]:
  html_path = input_dir / f'{spec.slug}.html'
  html_bytes: bytes | None = None
  json_asset_path: str | None = None
  html_labels: dict[str, str] = {}

  if html_path.is_file():
    html_bytes = html_path.read_bytes()
    html_text = html_bytes.decode('utf-8', errors='replace')
    json_asset_path = extract_benchmark_view_url(html_text, spec.slug)
    html_labels = extract_accessibility_labels(html_text)

  json_path = resolve_offline_json_path(input_dir, spec, json_asset_path)
  json_bytes = json_path.read_bytes()
  json_url = (
      urllib.parse.urljoin(VALS_ORIGIN, json_asset_path)
      if json_asset_path
      else f'file://{json_path.resolve()}'
  )
  return json_bytes, html_bytes, json_url, html_labels


def load_live_benchmark(
    spec: BenchmarkSpec, save_dir: pathlib.Path | None
) -> tuple[bytes, bytes, str, dict[str, str]]:
  html_bytes = fetch_bytes(spec.url)
  html_text = html_bytes.decode('utf-8', errors='replace')
  json_asset_path = extract_benchmark_view_url(html_text, spec.slug)
  json_url = urllib.parse.urljoin(VALS_ORIGIN, json_asset_path)
  json_bytes = fetch_bytes(json_url)
  html_labels = extract_accessibility_labels(html_text)

  if save_dir is not None:
    save_dir.mkdir(parents=True, exist_ok=True)
    (save_dir / f'{spec.slug}.html').write_bytes(html_bytes)
    (save_dir / f'{spec.slug}.json').write_bytes(json_bytes)

  return json_bytes, html_bytes, json_url, html_labels


def validate_benchmark_payload(
    json_bytes: bytes, spec: BenchmarkSpec
) -> tuple[dict[str, Any], dict[str, dict[str, Any]], str, str]:
  """Parse and fail-closed validate a Vals.ai benchmark_view JSON payload."""
  try:
    payload = json.loads(json_bytes.decode('utf-8'))
  except (UnicodeDecodeError, ValueError) as exc:
    raise ValueError(f'{spec.slug}: unparseable benchmark JSON: {exc}') from exc

  if not isinstance(payload, dict):
    raise ValueError(f'{spec.slug}: expected JSON object at top level')

  metadata = payload.get('metadata')
  tasks = payload.get('tasks')
  if not isinstance(metadata, dict) or not isinstance(tasks, dict):
    raise ValueError(f'{spec.slug}: payload missing metadata or tasks object')

  meta_slug = metadata.get('slug')
  if isinstance(meta_slug, str) and meta_slug != spec.slug:
    raise ValueError(
        f'{spec.slug}: metadata.slug mismatch (got {meta_slug!r})'
    )

  version = metadata.get('version')
  if version != spec.version:
    raise ValueError(
        f'{spec.slug}: version mismatch (expected {spec.version!r}, got {version!r}); refusing to mix benchmark scales'
    )

  updated = validate_iso_date(metadata.get('updated'), f'{spec.slug}.metadata.updated')

  overall = tasks.get('overall')
  if not isinstance(overall, dict):
    raise ValueError(f'{spec.slug}: tasks.overall must be an object')

  if len(overall) < MIN_BENCHMARK_MODELS:
    raise ValueError(
        f'{spec.slug}: expected at least {MIN_BENCHMARK_MODELS} models in tasks.overall, got {len(overall)}'
    )

  for key, row in overall.items():
    if not isinstance(key, str) or not key.strip() or not isinstance(row, dict):
      raise ValueError(f'{spec.slug}: malformed entry for key {key!r}')
    acc = row.get('accuracy')
    if not is_finite_number(acc) or float(acc) < 0.0 or float(acc) > 100.0:
      raise ValueError(
          f'{spec.slug}: invalid accuracy {acc!r} for {key} (must be within [0, 100])'
      )
    stderr = row.get('stderr')
    if stderr is not None and (
        not is_finite_number(stderr) or float(stderr) < 0.0 or float(stderr) > 100.0
    ):
      raise ValueError(f'{spec.slug}: invalid stderr {stderr!r} for {key}')
    cost = row.get('cost_per_test')
    if cost is not None and (not is_finite_number(cost) or float(cost) < 0.0):
      raise ValueError(f'{spec.slug}: invalid cost_per_test {cost!r} for {key}')

  return metadata, overall, version, updated


def provider_rank(vals_key: str) -> tuple[int, str]:
  """Deterministic priority key favoring first-party providers over routers."""
  prefix = vals_key.split('/', 1)[0].lower() if '/' in vals_key else ''
  try:
    rank = PROVIDER_PREFIX_PRIORITY.index(prefix)
  except ValueError:
    rank = len(PROVIDER_PREFIX_PRIORITY)
  return (rank, vals_key)


def find_multi_provider_duplicates(
    overall: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
  """Detect if any model suffix appears under multiple provider prefixes."""
  by_suffix: dict[str, list[str]] = {}
  for key, row in overall.items():
    canonical = row.get('model_key')
    suffix = (
        canonical.split('/', 1)[-1]
        if isinstance(canonical, str) and canonical
        else key.split('/', 1)[-1]
    )
    by_suffix.setdefault(suffix, []).append(key)

  duplicates: dict[str, dict[str, Any]] = {}
  for suffix, keys in sorted(by_suffix.items()):
    if len(keys) > 1:
      ordered = sorted(keys, key=provider_rank)
      duplicates[suffix] = {'candidates': ordered, 'canonical': ordered[0]}
  return duplicates


def clamp_score(value: float) -> float:
  return max(0.0, min(100.0, value))


def extract_effort(row: dict[str, Any]) -> str | None:
  val = row.get('reasoning_effort')
  if val is None or val == '':
    val = row.get('compute_effort')
  if val is None or val == '':
    return None
  return str(val)


def extract_harness(row: dict[str, Any], metadata: dict[str, Any]) -> str | None:
  val = row.get('harness')
  if val is None or val == '':
    val = metadata.get('harness')
  if val is None or val == '':
    return None
  return str(val)


def build_catalogue_entry(
    vals_key: str,
    row: dict[str, Any],
    metadata: dict[str, Any],
    spec: BenchmarkSpec,
    html_labels: dict[str, str],
) -> dict[str, Any]:
  raw_score = float(row['accuracy'])
  stderr = float(row['stderr']) if row.get('stderr') is not None else None
  score_low = (
      round(clamp_score(raw_score - 1.96 * stderr), 4)
      if stderr is not None
      else None
  )
  score_high = (
      round(clamp_score(raw_score + 1.96 * stderr), 4)
      if stderr is not None
      else None
  )
  cost_per_test = (
      float(row['cost_per_test'])
      if row.get('cost_per_test') is not None
      else None
  )
  latency = float(row['latency']) if is_finite_number(row.get('latency')) else None
  return {
      'key': vals_key,
      'name': resolve_human_label(vals_key, html_labels),
      'score': round(raw_score, 2),
      'rawScore': raw_score,
      'stderr': stderr,
      'scoreLow': score_low,
      'scoreHigh': score_high,
      'costPerTest': cost_per_test,
      'latency': latency,
      'harness': extract_harness(row, metadata),
      'effort': extract_effort(row),
      'provider': row.get('provider'),
      'source': spec.url,
  }


def resolve_mapping_key(
    mapping: ModelMapping, overall: dict[str, dict[str, Any]]
) -> tuple[str | None, list[str]]:
  """Resolve exact Vals.ai key deterministically from mapping.keys."""
  if mapping.match == 'unmatched' or not mapping.keys:
    return None, []
  hits = [key for key in mapping.keys if key in overall]
  if not hits:
    return None, []
  ordered = sorted(hits, key=provider_rank)
  return ordered[0], ordered


def build_score_entry(
    model: str,
    mapping: ModelMapping,
    spec: BenchmarkSpec,
    updated: str,
    overall: dict[str, dict[str, Any]],
    catalogue_by_key: dict[str, dict[str, Any]],
    html_labels: dict[str, str],
) -> tuple[dict[str, Any], list[str]]:
  """Construct one reviewed meta.valsScores.<mapKey>[model] entry."""
  resolved_key, candidates = resolve_mapping_key(mapping, overall)
  if resolved_key is not None:
    cat = catalogue_by_key[resolved_key]
    note = mapping.note
    if len(candidates) > 1:
      note = (
          f'{note} Multiple provider entries present ({", ".join(candidates)});'
          f' selected canonical {resolved_key}.'
      )
    return (
        {
            'version': spec.version,
            'score': cat['score'],
            'rawScore': cat['rawScore'],
            'stderr': cat['stderr'],
            'scoreLow': cat['scoreLow'],
            'scoreHigh': cat['scoreHigh'],
            'costPerTest': cat['costPerTest'],
            'harness': cat['harness'],
            'effort': cat['effort'],
            'slug': resolved_key,
            'name': cat['name'],
            'date': updated,
            'source': spec.url,
            'match': mapping.match,
            'note': note,
        },
        candidates,
    )

  # Explicit unmatched gap (v5.x explicit-gap discipline).
  if mapping.keys:
    preferred_key = mapping.keys[0]
    preferred_name = resolve_human_label(preferred_key, html_labels)
    gap_note = (
        f'Reviewed Vals.ai key {preferred_key} is not published on {spec.label} ({updated});'
        ' score withheld rather than cross-filled from another benchmark.'
    )
  else:
    preferred_key = None
    preferred_name = None
    gap_note = mapping.note

  return (
      {
          'version': spec.version,
          'score': None,
          'rawScore': None,
          'stderr': None,
          'scoreLow': None,
          'scoreHigh': None,
          'costPerTest': None,
          'harness': None,
          'effort': None,
          'slug': preferred_key,
          'name': preferred_name,
          'date': updated,
          'source': spec.url,
          'match': 'unmatched',
          'note': gap_note,
      },
      [],
  )


def validate_model_map() -> None:
  for model, mapping in VALS_MODEL_MAP.items():
    if not isinstance(model, str) or not model.strip():
      raise ValueError('Empty model name in VALS_MODEL_MAP')
    if mapping.match not in ('exact', 'alias', 'unmatched'):
      raise ValueError(f'{model}: invalid match kind {mapping.match!r}')
    if not mapping.note.strip():
      raise ValueError(f'{model}: mapping note must be non-empty')
    if mapping.match == 'unmatched' and mapping.keys:
      raise ValueError(f'{model}: unmatched entry cannot specify keys')
    if mapping.match in ('exact', 'alias') and not mapping.keys:
      raise ValueError(f'{model}: matched entry must specify at least one key')


def check_points_coverage(points_path: pathlib.Path) -> list[str]:
  payload = json.loads(points_path.read_text(encoding='utf-8'))
  points = payload.get('points') if isinstance(payload, dict) else None
  if not isinstance(points, list):
    raise ValueError(f'{points_path}: expected object with points array')
  models = sorted({p['model'] for p in points if isinstance(p, dict) and 'model' in p})
  return [m for m in models if m not in VALS_MODEL_MAP]


def process_all(
    *,
    input_dir: pathlib.Path | None,
    live: bool,
    save_dir: pathlib.Path | None,
    points_path: pathlib.Path | None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
  validate_model_map()
  uncovered_points_models: list[str] = []
  if points_path is not None:
    uncovered_points_models = check_points_coverage(points_path)

  generated_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
  source_kind = 'live' if live else 'offline'

  catalogue_benchmarks: dict[str, Any] = {}
  vals_scores: dict[str, dict[str, Any]] = {}
  meta_benchmarks: dict[str, dict[str, Any]] = {}
  vals_counts: dict[str, int] = {}
  receipt_benchmarks: dict[str, Any] = {}
  updated_dates: list[str] = []

  mapped_vals_keys = {
      key for mapping in VALS_MODEL_MAP.values() for key in mapping.keys
  }

  for spec in BENCHMARKS:
    if live:
      json_bytes, html_bytes, json_url, html_labels = load_live_benchmark(
          spec, save_dir
      )
    else:
      assert input_dir is not None
      json_bytes, html_bytes, json_url, html_labels = load_offline_benchmark(
          input_dir, spec
      )

    metadata, overall, version, updated = validate_benchmark_payload(
        json_bytes, spec
    )
    updated_dates.append(updated)
    json_sha256 = sha256_bytes(json_bytes)
    html_sha256 = sha256_bytes(html_bytes) if html_bytes is not None else None
    multi_provider = find_multi_provider_duplicates(overall)

    catalogue_by_key: dict[str, dict[str, Any]] = {
        vals_key: build_catalogue_entry(
            vals_key, row, metadata, spec, html_labels
        )
        for vals_key, row in overall.items()
    }

    sorted_models = sorted(
        catalogue_by_key.values(),
        key=lambda rec: (-rec['rawScore'], rec['key']),
    )

    catalogue_benchmarks[spec.benchmark_id] = {
        'slug': spec.slug,
        'mapKey': spec.map_key,
        'label': spec.label,
        'version': version,
        'updated': updated,
        'url': spec.url,
        'jsonUrl': json_url,
        'jsonSha256': json_sha256,
        'htmlSha256': html_sha256,
        'harness': metadata.get('harness'),
        'totalModels': len(overall),
        'models': sorted_models,
    }

    score_map: dict[str, Any] = {}
    mapping_details: dict[str, Any] = {}
    matched_count = 0
    exact_count = 0
    alias_count = 0
    unmatched_models: list[str] = []

    for model in sorted(VALS_MODEL_MAP):
      mapping = VALS_MODEL_MAP[model]
      entry, candidates = build_score_entry(
          model, mapping, spec, updated, overall, catalogue_by_key, html_labels
      )
      score_map[model] = entry
      if entry['score'] is not None:
        matched_count += 1
        if entry['match'] == 'exact':
          exact_count += 1
        elif entry['match'] == 'alias':
          alias_count += 1
      else:
        unmatched_models.append(model)

      mapping_details[model] = {
          'match': entry['match'],
          'valsKey': entry['slug'],
          'name': entry['name'],
          'score': entry['score'],
          'rawScore': entry['rawScore'],
          'stderr': entry['stderr'],
          'scoreLow': entry['scoreLow'],
          'scoreHigh': entry['scoreHigh'],
          'costPerTest': entry['costPerTest'],
          'harness': entry['harness'],
          'effort': entry['effort'],
          'candidateKeys': candidates,
          'note': entry['note'],
      }

    vals_scores[spec.map_key] = score_map
    vals_counts[spec.map_key] = len(overall)
    meta_benchmarks[spec.benchmark_id] = {
        'label': spec.label,
        'short': spec.short,
        'version': version,
        'date': updated,
        'count': len(overall),
        'kind': spec.kind,
        'metric': spec.metric,
        'source': spec.url,
    }

    unmapped_vals_keys = sorted(set(overall) - mapped_vals_keys)
    receipt_benchmarks[spec.benchmark_id] = {
        'slug': spec.slug,
        'mapKey': spec.map_key,
        'url': spec.url,
        'jsonUrl': json_url,
        'jsonSha256': json_sha256,
        'htmlSha256': html_sha256,
        'version': version,
        'updated': updated,
        'totalModels': len(overall),
        'reviewedModels': len(VALS_MODEL_MAP),
        'matched': matched_count,
        'exactMatches': exact_count,
        'aliasMatches': alias_count,
        'unmatched': len(unmatched_models),
        'unmatchedModels': unmatched_models,
        'unmappedValsKeys': unmapped_vals_keys,
        'multiProviderDuplicates': multi_provider,
        'mappings': mapping_details,
    }

  vals_date = max(updated_dates)
  catalogue_doc = {
      'source': f'{VALS_ORIGIN}/benchmarks',
      'retrievedAt': generated_at,
      'valsDate': vals_date,
      'benchmarks': catalogue_benchmarks,
  }
  preview_doc = {
      'generatedAt': generated_at,
      'sourceKind': source_kind,
      'valsDate': vals_date,
      'valsCatalogueCounts': vals_counts,
      'benchmarks': meta_benchmarks,
      'valsScores': vals_scores,
      'uncoveredPointsModels': uncovered_points_models,
      'summary': {
          bid: {
              'slug': info['slug'],
              'mapKey': info['mapKey'],
              'version': info['version'],
              'updated': info['updated'],
              'totalModels': info['totalModels'],
              'reviewedModels': info['reviewedModels'],
              'matched': info['matched'],
              'exactMatches': info['exactMatches'],
              'aliasMatches': info['aliasMatches'],
              'unmatched': info['unmatched'],
              'unmappedValsKeys': info['unmappedValsKeys'],
              'multiProviderDuplicates': info['multiProviderDuplicates'],
          }
          for bid, info in receipt_benchmarks.items()
      },
      'catalogue': catalogue_doc,
  }
  receipt_doc = {
      'action': 'vals-catalogue-refresh',
      'generatedAt': generated_at,
      'sourceKind': source_kind,
      'valsDate': vals_date,
      'valsCatalogueCounts': vals_counts,
      'reviewedModels': len(VALS_MODEL_MAP),
      'uncoveredPointsModels': uncovered_points_models,
      'benchmarks': receipt_benchmarks,
  }
  return catalogue_doc, preview_doc, receipt_doc


def receipt_file_ref(path: pathlib.Path) -> str:
  resolved = path.resolve()
  try:
    return resolved.relative_to(ROOT).as_posix()
  except ValueError:
    return str(resolved)


def write_json_atomic(path: pathlib.Path, data: Any) -> str:
  text = json.dumps(data, indent=2) + '\n'
  path.parent.mkdir(parents=True, exist_ok=True)
  tmp_path = path.with_name(path.name + '.tmp')
  try:
    tmp_path.write_text(text, encoding='utf-8')
    tmp_path.replace(path)
  finally:
    if tmp_path.exists():
      tmp_path.unlink()
  return sha256_bytes(text.encode('utf-8'))


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
  parser = argparse.ArgumentParser(description=__doc__)
  mode = parser.add_mutually_exclusive_group(required=True)
  mode.add_argument(
      '--input-dir',
      type=pathlib.Path,
      help='Directory with saved <slug>.html and <slug>.json (or benchmark_view_*.json) files',
  )
  mode.add_argument(
      '--live',
      action='store_true',
      help='Fetch live HTML and benchmark_view JSONs from vals.ai',
  )
  parser.add_argument(
      '--save-dir',
      type=pathlib.Path,
      help='Optional directory to save fetched HTML/JSON payloads in --live mode',
  )
  parser.add_argument(
      '--write',
      action='store_true',
      help='Write data/vals-catalogue.json and update data/meta.json (dry run by default)',
  )
  parser.add_argument(
      '--out-dir',
      type=pathlib.Path,
      help='Target data directory for --write (defaults to ./data)',
  )
  parser.add_argument(
      '--preview',
      type=pathlib.Path,
      help='Write dry-run/preview JSON output to this path without modifying data/',
  )
  parser.add_argument(
      '--receipt',
      type=pathlib.Path,
      help='Write full provenance receipt JSON to this path',
  )
  parser.add_argument(
      '--points',
      type=pathlib.Path,
      help='Optional points.json path to audit model coverage against VALS_MODEL_MAP',
  )
  return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
  args = parse_args(argv)
  if args.save_dir is not None and not args.live:
    raise ValueError('--save-dir can only be used with --live')

  catalogue_doc, preview_doc, receipt_doc = process_all(
      input_dir=args.input_dir.resolve() if args.input_dir else None,
      live=args.live,
      save_dir=args.save_dir.resolve() if args.save_dir else None,
      points_path=args.points.resolve() if args.points else None,
  )

  receipt_doc['written'] = bool(args.write)

  if args.preview:
    write_json_atomic(args.preview.resolve(), preview_doc)

  if args.write:
    out_dir = args.out_dir.resolve() if args.out_dir else ROOT / 'data'
    catalogue_path = out_dir / 'vals-catalogue.json'
    meta_path = out_dir / 'meta.json'
    if not meta_path.is_file():
      raise FileNotFoundError(f'Missing meta.json at {meta_path}')

    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    meta['valsScores'] = preview_doc['valsScores']
    meta['valsDate'] = preview_doc['valsDate']
    meta['valsCatalogueCounts'] = preview_doc['valsCatalogueCounts']
    meta_benchmarks = meta.setdefault('benchmarks', {})
    for bid, info in preview_doc['benchmarks'].items():
      meta_benchmarks[bid] = info

    cat_sha = write_json_atomic(catalogue_path, catalogue_doc)
    meta_sha = write_json_atomic(meta_path, meta)
    receipt_doc['outputs'] = {
        'catalogue': {'file': receipt_file_ref(catalogue_path), 'sha256': cat_sha},
        'meta': {'file': receipt_file_ref(meta_path), 'sha256': meta_sha},
    }

  if args.receipt:
    write_json_atomic(args.receipt.resolve(), receipt_doc)

  mode_label = 'WRITE' if args.write else 'DRY-RUN'
  for bid, info in receipt_doc['benchmarks'].items():
    print(
        f'[{mode_label}] {bid} (v{info["version"]}, updated {info["updated"]}): '
        f'{info["matched"]}/{info["reviewedModels"]} matched '
        f'({info["exactMatches"]} exact, {info["aliasMatches"]} alias, '
        f'{info["unmatched"]} unmatched; {info["totalModels"]} Vals models)'
    )
  if receipt_doc['uncoveredPointsModels']:
    print(
        f'WARNING: points.json models not in VALS_MODEL_MAP: {receipt_doc["uncoveredPointsModels"]}',
        file=sys.stderr,
    )
  return 0


if __name__ == '__main__':
  raise SystemExit(main())
