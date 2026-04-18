# Novel Flow Agents

AI Agent system for automated novel creation using CrewAI framework.

## Setup

```bash
# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate  # Linux/Mac
# or .venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt
```

## Configuration

Copy `.env.example` to `.env` and configure API keys:

```bash
cp .env.example .env
```

## Architecture

- **agents/**: Agent implementations (OutlineAgent, CharacterAgent, etc.)
- **memory/**: Agent memory system
- **crew/**: CrewAI crew definitions
- **utils/**: Utility functions and helpers

## Usage

```bash
# Run tests
pytest

# Run main agent system
python src/main.py
```