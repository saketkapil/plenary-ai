if __name__ == "__main__":
    from backend.services.agents.orchestrator import run_meeting_intelligence
    from backend.services.agents.schemas import AgentCapability
    from backend.database.database import SessionLocal

    db = SessionLocal()

    result = run_meeting_intelligence(
        meeting_id=1,      # Replace with an actual meeting ID
        requested_caps=[
            AgentCapability.SUMMARIZER,
            AgentCapability.ACTION_ITEM,
            AgentCapability.DECISION,
            AgentCapability.RISK,
        ],
        db=db,
        user_id=1          # Replace with an actual user ID
    )

    print(result.model_dump_json(indent=2))