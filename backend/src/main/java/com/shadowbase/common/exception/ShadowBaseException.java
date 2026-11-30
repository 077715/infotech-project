package com.shadowbase.common.exception;

import org.springframework.http.HttpStatus;

/**
 * Base domain exception for ShadowBase control-plane operations.
 */
public class ShadowBaseException extends RuntimeException {

    private final HttpStatus status;
    private final String errorCode;

    public ShadowBaseException(HttpStatus status, String errorCode, String message) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
    }

    public ShadowBaseException(HttpStatus status, String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
        this.errorCode = errorCode;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
