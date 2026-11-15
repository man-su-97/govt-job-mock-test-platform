from fastapi import HTTPException, status


class DomainException(HTTPException):
    def __init__(self, detail: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        super().__init__(status_code=status_code, detail=detail)


class NotFoundException(DomainException):
    def __init__(self, detail: str = "Resource not found"):
        super().__init__(detail=detail, status_code=status.HTTP_404_NOT_FOUND)


class ForbiddenException(DomainException):
    def __init__(self, detail: str = "Permission denied"):
        super().__init__(detail=detail, status_code=status.HTTP_403_FORBIDDEN)


class StaleVersionConflictException(DomainException):
    def __init__(self, current_version: int, detail: str = "STALE_VERSION"):
        super().__init__(
            detail=f"{detail}: Incoming version is older or equal to current version {current_version}",
            status_code=status.HTTP_409_CONFLICT,
        )


class ExamExpiredException(DomainException):
    def __init__(self, detail: str = "Examination session has already expired or submitted"):
        super().__init__(detail=detail, status_code=status.HTTP_400_BAD_REQUEST)
