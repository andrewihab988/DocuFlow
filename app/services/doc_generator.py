from google import genai
from google.genai import types

from app.config import settings
from app.prompts.system_prompt import DOC_GENERATION_SYSTEM_PROMPT
from app.services.diagram_theme import apply_diagram_theme, apply_themes_to_markdown
from app.services.document_sections import normalize_document_sections
from app.services.mermaid_validator import normalize_mermaid_blocks


class DocGeneratorService:
    def __init__(self) -> None:
        self._client = genai.Client(api_key=settings.google_api_key)
        self._model = settings.gemini_model

    def generate(
        self,
        *,
        project_name: str,
        business_requirements: str | None = None,
        input_context: str | None = None,
    ) -> str:
        system_instruction = DOC_GENERATION_SYSTEM_PROMPT.replace(
            "{project_name}", project_name
        )

        prompt_parts = [f"Project name: {project_name}"]

        if business_requirements:
            prompt_parts.append(
                "## Business Requirements\n\n"
                f"{business_requirements.strip()}"
            )

        if input_context:
            prompt_parts.append(
                "## Technical Context (code or raw text)\n\n"
                f"{input_context.strip()}"
            )

        prompt_parts.append(
            "Analyze the inputs above and produce a complete Markdown document "
            "with BOTH sections: (1) High-Level Design (HLD) and (2) Low-Level Design (LLD). "
            "Do not omit the HLD section."
        )

        user_prompt = "\n\n".join(prompt_parts)

        response = self._client.models.generate_content(
            model=self._model,
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.2,
            ),
        )

        raw_text = response.text
        if not raw_text:
            raise ValueError("Gemini returned an empty response.")

        return normalize_document_sections(
            apply_themes_to_markdown(normalize_mermaid_blocks(raw_text.strip())),
            project_name,
        )

    def modify_diagram(
        self,
        *,
        source: str,
        modification_instruction: str,
        project_name: str | None = None,
    ) -> str:
        from app.prompts.diagram_prompt import DIAGRAM_MODIFICATION_SYSTEM_PROMPT

        context_parts = [
            "Current Mermaid diagram:\n",
            source.strip(),
            "\n\nModification instruction:\n",
            modification_instruction.strip(),
        ]
        if project_name:
            context_parts.insert(0, f"Project: {project_name}\n\n")

        response = self._client.models.generate_content(
            model=self._model,
            contents="".join(context_parts),
            config=types.GenerateContentConfig(
                system_instruction=DIAGRAM_MODIFICATION_SYSTEM_PROMPT,
                temperature=0.2,
            ),
        )

        raw_text = response.text
        if not raw_text:
            raise ValueError("Gemini returned an empty response.")

        cleaned = raw_text.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.removeprefix("```mermaid").removeprefix("```").strip()
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3].strip()

        cleaned = apply_diagram_theme(cleaned)
        return cleaned
