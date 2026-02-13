# 📦 moltron-package-installer

> *Instale pacotes no sistema tentando múltiplos métodos automaticamente*

Skill criado com [Moltron](https://github.com/theredlobstercartel) para o ecossistema OpenClaw. Gerencia instalação de pacotes tentando métodos na ordem: **brew → apt → binary download**.

## 🚀 Instalação

```bash
# Clone o repositório
git clone https://github.com/theredlobstercartel/moltron-package-installer.git
cd moltron-package-installer

# Instale dependências
npm install

# Compile
npm run build
```

## 📖 Uso

### CLI

```bash
# Instalar pacote (tenta brew → apt → binary)
node dist/index.js install <package-name>

# Forçar método específico
node dist/index.js install <package-name> --force-method=brew

# Dry run (mostra o que faria sem executar)
node dist/index.js install <package-name> --dry-run
```

### Exemplos

```bash
# Instalar htop
node dist/index.js install htop

# Forçar instalação via apt
node dist/index.js install nginx --force-method=apt

# Ver o que aconteceria
node dist/index.js install nodejs --dry-run
```

## 🔧 Métodos de Instalação

| Prioridade | Método | Quando Usado |
|------------|--------|--------------|
| 1️⃣ | **Homebrew** | Se brew estiver instalado e pacote existir |
| 2️⃣ | **Apt** | Se estiver em Ubuntu/Debian com apt |
| 3️⃣ | **Binary** | Download direto para pacotes conhecidos |

## 📊 Saída

Retorna JSON com resultado da instalação:

```json
{
  "success": true,
  "method": "brew",
  "version": "3.2.2",
  "path": "/home/linuxbrew/.linuxbrew/bin/htop",
  "duration": 5234
}
```

| Campo | Descrição |
|-------|-----------|
| `success` | Se a instalação funcionou |
| `method` | Qual método funcionou |
| `version` | Versão detectada do pacote |
| `path` | Caminho do binário instalado |
| `duration` | Tempo em milissegundos |

## 🧪 Scoring

Após usar o skill, avalie com o script de scoring:

```bash
node score.js --insert <score>

# Ver histórico
node score.js --list
```

**Critérios de avaliação:**

| Score | Critério |
|-------|----------|
| 100 | Instalou no primeiro método (brew) |
| 90 | Instalou no segundo método (apt) |
| 70 | Instalou via binary download |
| 50 | Pacote já estava instalado |
| 0 | Todos os métodos falharam |

## 📡 Observabilidade

Este skill envia traces OpenTelemetry para Signoz:
- Endpoint: `http://localhost:4318`
- Service name: `moltron-package-installer`
- Métricas: tempo por método, taxa de sucesso

## 🏗️ Arquitetura

Veja os diagramas Mermaid em `mermaid/`:
- `architecture.mmd` - Visão geral do sistema
- `workflow.mmd` - Fluxo de execução
- `components.mmd` - Relacionamento de componentes

## 🛠️ Desenvolvimento

```bash
# Editar código
vim src/index.ts

# Recompilar
npm run build

# Testar
node dist/index.js install <package>
```

## 📦 Stack

- [SmythOS SDK](https://smythos.github.io/sre/sdk/) - Framework de agentes
- [OpenTelemetry](https://opentelemetry.io/) - Observabilidade
- [Signoz](https://signoz.io/) - Coletor de traces
- [Moltron](https://github.com/theredlobstercartel) - Criador de skills

## 🦞 The Red Lobster Cartel

Parte da fábrica de software pessoal onde IA e humanos colaboram.

- **Org**: https://github.com/theredlobstercartel
- **Main repo**: https://github.com/theredlobstercartel/red-lobster-cartel

---

*Construído com 🦞 e código*
