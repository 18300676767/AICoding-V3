/**
 * 向量生成器实现
 */

import { EmbeddingModel, CodeEntity } from '../types';
import { EmbeddingModelConfig, DEFAULT_MODEL_CONFIG } from './models';
import axios from 'axios';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 本地向量模型实现（通过 Python 脚本调用 sentence-transformers）
 */
export class LocalEmbeddingModel implements EmbeddingModel {
  private config: EmbeddingModelConfig;
  private dimension: number;
  private pythonScriptPath: string;

  constructor(config: EmbeddingModelConfig = DEFAULT_MODEL_CONFIG) {
    this.config = config;
    this.dimension = config.dimension || 384;
    // Python 脚本路径（将在项目根目录创建）
    this.pythonScriptPath = path.join(__dirname, '../../../../scripts/embed.py');
  }

  async embed(text: string): Promise<number[]> {
    const results = await this.embedBatch([text]);
    return results[0];
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    // 通过 Python 脚本调用 sentence-transformers
    return new Promise((resolve, reject) => {
      const pythonScript = `
import sys
import json
from sentence_transformers import SentenceTransformer

model_name = sys.argv[1]
texts = json.loads(sys.argv[2])

model = SentenceTransformer(model_name)
embeddings = model.encode(texts, show_progress_bar=False)
result = [emb.tolist() for emb in embeddings]
print(json.dumps(result))
`;

      // 临时保存 Python 脚本
      const scriptPath = path.join(__dirname, '../../../../scripts/embed_temp.py');
      const scriptDir = path.dirname(scriptPath);
      if (!fs.existsSync(scriptDir)) {
        fs.mkdirSync(scriptDir, { recursive: true });
      }
      fs.writeFileSync(scriptPath, pythonScript, 'utf-8');

      const python = spawn('python', [
        scriptPath,
        this.config.model || 'all-MiniLM-L6-v2',
        JSON.stringify(texts)
      ]);

      let stdout = '';
      let stderr = '';

      python.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      python.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      python.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Python script failed: ${stderr}`));
          return;
        }

        try {
          const embeddings = JSON.parse(stdout.trim());
          resolve(embeddings);
        } catch (error: any) {
          reject(new Error(`Failed to parse embeddings: ${error.message}`));
        }
      });

      python.on('error', (error) => {
        reject(new Error(`Failed to spawn Python process: ${error.message}. Make sure Python and sentence-transformers are installed.`));
      });
    });
  }

  getDimension(): number {
    return this.dimension;
  }
}

/**
 * OpenAI 向量模型实现
 */
export class OpenAIEmbeddingModel implements EmbeddingModel {
  private config: EmbeddingModelConfig;
  private dimension: number;
  private apiKey: string;
  private apiUrl: string;

  constructor(config: EmbeddingModelConfig) {
    this.config = config;
    this.dimension = config.dimension || 1536;
    this.apiKey = config.apiKey || process.env.OPENAI_API_KEY || '';
    this.apiUrl = config.apiUrl || 'https://api.openai.com/v1/embeddings';

    if (!this.apiKey) {
      throw new Error('OpenAI API key is required');
    }
  }

  async embed(text: string): Promise<number[]> {
    const results = await this.embedBatch([text]);
    return results[0];
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    try {
      const response = await axios.post(
        this.apiUrl,
        {
          model: this.config.model || 'text-embedding-3-small',
          input: texts
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const embeddings = response.data.data.map((item: any) => item.embedding);
      return embeddings;
    } catch (error: any) {
      throw new Error(`OpenAI embedding failed: ${error.message}`);
    }
  }

  getDimension(): number {
    return this.dimension;
  }
}

/**
 * Ollama 向量模型实现（如果支持）
 */
export class OllamaEmbeddingModel implements EmbeddingModel {
  private config: EmbeddingModelConfig;
  private dimension: number;
  private apiUrl: string;

  constructor(config: EmbeddingModelConfig) {
    this.config = config;
    this.dimension = config.dimension || 768;
    this.apiUrl = config.apiUrl || 'http://127.0.0.1:11434';
  }

  async embed(text: string): Promise<number[]> {
    const results = await this.embedBatch([text]);
    return results[0];
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    try {
      // Ollama 可能不支持批量，逐个调用
      const embeddings: number[][] = [];
      for (const text of texts) {
        const response = await axios.post(
          `${this.apiUrl}/api/embeddings`,
          {
            model: this.config.model || 'nomic-embed-text',
            prompt: text
          }
        );

        if (response.data.embedding) {
          embeddings.push(response.data.embedding);
        } else {
          throw new Error('No embedding in response');
        }
      }
      return embeddings;
    } catch (error: any) {
      throw new Error(`Ollama embedding failed: ${error.message}`);
    }
  }

  getDimension(): number {
    return this.dimension;
  }
}

/**
 * 创建向量模型实例
 */
export function createEmbeddingModel(config: EmbeddingModelConfig): EmbeddingModel {
  switch (config.provider) {
    case 'local':
      return new LocalEmbeddingModel(config);
    case 'openai':
      return new OpenAIEmbeddingModel(config);
    case 'ollama':
      return new OllamaEmbeddingModel(config);
    default:
      throw new Error(`Unsupported embedding provider: ${config.provider}`);
  }
}

