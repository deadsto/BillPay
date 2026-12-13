# AI financial assistant

`POST /ai/chat` authenticates the caller and passes only that user's SQL rows to a small, validated tool set: upcoming bills, monthly expenses, subscription summary, savings progress, monthly savings recommendations, and duplicate subscription names. With `OPENAI_API_KEY`, the service uses an OpenAI-compatible Chat Completions endpoint and function tool calls (`OPENAI_BASE_URL`, `OPENAI_MODEL` are configurable). Without the key, a local intent fallback still invokes the same user-scoped tools. Provider errors also fall back locally. Conversation records go to MongoDB best-effort; provider keys and bearer tokens are never logged.

```mermaid
sequenceDiagram
  participant U as User
  participant API as FastAPI /ai/chat
  participant L as LLM (optional)
  participant T as Validated finance tools
  participant DB as PostgreSQL
  U->>API: Natural language question + JWT
  API->>L: Prompt and tool definitions
  L-->>API: Tool call request
  API->>T: Validate tool name and arguments
  T->>DB: Query using authenticated user ID
  DB-->>T: User's records only
  T-->>API: Financial values
  API->>L: Tool results (if provider is configured)
  L-->>API: Explanation
  API-->>U: Answer and tools used
```

The assistant is read-only and cannot initiate payments or mutate financial data. Recommendations are informational, not financial advice.
