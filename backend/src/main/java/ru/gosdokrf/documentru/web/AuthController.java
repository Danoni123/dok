package ru.gosdokrf.documentru.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.service.AuthService;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public Dtos.UserDto register(@Valid @RequestBody Dtos.RegisterRequest request,
                                 HttpServletRequest httpRequest,
                                 HttpServletResponse httpResponse) {
        User user = authService.register(request, httpRequest, httpResponse);
        return AuthService.toDto(user);
    }

    @PostMapping("/login")
    public Dtos.UserDto login(@Valid @RequestBody Dtos.LoginRequest request,
                              HttpServletRequest httpRequest,
                              HttpServletResponse httpResponse) {
        User user = authService.login(request, httpRequest, httpResponse);
        return AuthService.toDto(user);
    }

    @PostMapping("/logout")
    public Map<String, Boolean> logout(HttpServletRequest request) {
        authService.logout(request);
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public ResponseEntity<Dtos.UserDto> me() {
        try {
            return ResponseEntity.ok(AuthService.toDto(authService.currentUser()));
        } catch (ApiException ex) {
            return ResponseEntity.status(ex.getStatus()).build();
        }
    }

    @PutMapping("/profile")
    public Dtos.UserDto updateProfile(@Valid @RequestBody Dtos.UpdateProfileRequest request) {
        User user = authService.currentUser();
        return AuthService.toDto(authService.updateProfile(user, request));
    }

    @PostMapping("/password")
    public Map<String, Boolean> changePassword(@Valid @RequestBody Dtos.ChangePasswordRequest request) {
        User user = authService.currentUser();
        authService.changePassword(user, request);
        return Map.of("ok", true);
    }
}
