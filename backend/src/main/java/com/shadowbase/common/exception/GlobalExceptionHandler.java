package com.shadowbase.common.exception;

import com.shadowbase.common.api.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;
import java.util.stream.Collectors;

/**
 * Translates domain, validation, and unexpected exceptions into consistent API responses.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    public record ErrorDetail(String errorCode, String path, Map<String, String> fieldErrors) {}

    @ExceptionHandler(ShadowBaseException.class)
    public ResponseEntity<ApiResponse<ErrorDetail>> handleShadowBaseException(
            ShadowBaseException ex, HttpServletRequest request) {
        ErrorDetail detail = new ErrorDetail(ex.getErrorCode(), request.getRequestURI(), null);
        return ResponseEntity.status(ex.getStatus())
                .body(ApiResponse.error(ex.getMessage(), detail));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<ErrorDetail>> handleValidationException(
            MethodArgumentNotValidException ex, HttpServletRequest request) {
        Map<String, String> fieldErrors = ex.getBindingResult().getFieldErrors().stream()
                .collect(Collectors.toMap(
                        FieldError::getField,
                        err -> err.getDefaultMessage() != null ? err.getDefaultMessage() : "Invalid value",
                        (first, second) -> first
                ));
        ErrorDetail detail = new ErrorDetail("VALIDATION_FAILED", request.getRequestURI(), fieldErrors);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.error("Request validation failed", detail));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<ErrorDetail>> handleUnexpectedException(
            Exception ex, HttpServletRequest request) {
        ErrorDetail detail = new ErrorDetail("INTERNAL_ERROR", request.getRequestURI(), null);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.error(ex.getMessage() != null ? ex.getMessage() : "Unexpected server error", detail));
    }
}
