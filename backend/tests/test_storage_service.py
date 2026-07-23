import os

from backend.services import storage_service


def test_upload_file_falls_back_to_local_storage(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCAL_STORAGE_ROOT", str(tmp_path))

    def fail_client():
        raise RuntimeError("simulated storage failure")

    monkeypatch.setattr(storage_service, "_get_client", fail_client)

    object_key = storage_service.upload_file(
        file_bytes=b"demo-bytes",
        object_key="users/1/meetings/test/file.mp4",
        content_type="video/mp4",
    )

    assert object_key == "users/1/meetings/test/file.mp4"
    assert (tmp_path / "users/1/meetings/test/file.mp4").exists()
    assert (tmp_path / "users/1/meetings/test/file.mp4").read_bytes() == b"demo-bytes"
