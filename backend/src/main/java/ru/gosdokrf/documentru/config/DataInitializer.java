package ru.gosdokrf.documentru.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import ru.gosdokrf.documentru.model.Role;
import ru.gosdokrf.documentru.model.Source;
import ru.gosdokrf.documentru.model.SourceType;
import ru.gosdokrf.documentru.model.User;
import ru.gosdokrf.documentru.repo.SourceRepository;
import ru.gosdokrf.documentru.repo.UserRepository;
import ru.gosdokrf.documentru.service.IngestionService;
import ru.gosdokrf.documentru.service.TemplateService;

import java.util.Locale;

@Component
@Order(1)
public class DataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final SourceRepository sourceRepository;
    private final PasswordEncoder passwordEncoder;
    private final TemplateService templateService;
    private final IngestionService ingestionService;

    @Value("${app.admin-email:}")
    private String adminEmail;
    @Value("${app.admin-password:}")
    private String adminPassword;

    public DataInitializer(UserRepository userRepository,
                           SourceRepository sourceRepository,
                           PasswordEncoder passwordEncoder,
                           TemplateService templateService,
                           IngestionService ingestionService) {
        this.userRepository = userRepository;
        this.sourceRepository = sourceRepository;
        this.passwordEncoder = passwordEncoder;
        this.templateService = templateService;
        this.ingestionService = ingestionService;
    }

    @Override
    public void run(ApplicationArguments args) {
        seedAdmin();
        seedSources();
        try {
            int count = templateService.bootstrapFromCatalog();
            log.info("Каталог шаблонов синхронизирован: {} шаблонов", count);
        } catch (Exception ex) {
            log.error("Не удалось загрузить каталог шаблонов", ex);
        }
        if (ingestionService.needsInitialSync()) {
            log.info("База документов пуста или требует обновления — запускаю фоновую синхронизацию с официальных источников");
            ingestionService.syncAllAsync("startup");
        } else {
            log.info("База документов уже наполнена — синхронизация выполнится по расписанию");
        }
    }

    private void seedAdmin() {
        String email = adminEmail == null ? "" : adminEmail.trim().toLowerCase(Locale.ROOT);
        String password = adminPassword == null ? "" : adminPassword;
        if (email.isEmpty() || password.isEmpty()) {
            log.warn("ADMIN_EMAIL / ADMIN_PASSWORD не заданы — администратор не создан");
            return;
        }
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            user = new User();
            user.setEmail(email);
            user.setFullName("Администратор сервиса");
            user.setPasswordHash(passwordEncoder.encode(password));
            user.setRole(Role.ADMIN);
            userRepository.save(user);
            log.info("Создан администратор из переменных окружения: {}", email);
            return;
        }
        boolean changed = false;
        if (user.getRole() != Role.ADMIN) {
            user.setRole(Role.ADMIN);
            changed = true;
        }
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            user.setPasswordHash(passwordEncoder.encode(password));
            changed = true;
        }
        if (changed) {
            userRepository.save(user);
            log.info("Учётная запись администратора обновлена: {}", email);
        }
    }

    private void seedSources() {
        upsertSource(
                IngestionService.SOURCE_PRAVO,
                "Официальное опубликование правовых актов",
                "Официальный портал publication.pravo.gov.ru — государственная информационная система, в которой публикуются федеральные конституционные законы, федеральные законы, акты Президента и Правительства РФ, акты федеральных органов исполнительной власти, конституции и уставы субъектов, решения Конституционного Суда РФ, международные договоры и резолюции Совета Безопасности ООН. Документы загружаются через официальный API портала и обновляются автоматически по расписанию.",
                "http://publication.pravo.gov.ru",
                SourceType.API,
                "Официальные открытые данные (publication.pravo.gov.ru)"
        );
        upsertSource(
                IngestionService.SOURCE_TEMPLATES,
                "Открытые шаблоны документов (CC0)",
                "Шаблоны договора оказания услуг с самозанятым и акта выполненных работ из открытого репозитория capysta2016/samozanyaty-docs-templates. Тексты автоматически синхронизируются с GitHub и распространяются на условиях CC0 1.0 Universal (общественное достояние).",
                "https://github.com/capysta2016/samozanyaty-docs-templates",
                SourceType.OPEN_DATA,
                "CC0 1.0 Universal"
        );
    }

    private void upsertSource(String code, String name, String description, String url, SourceType type, String license) {
        Source source = sourceRepository.findByCode(code).orElseGet(Source::new);
        source.setCode(code);
        source.setName(name);
        source.setDescription(description);
        source.setUrl(url);
        source.setType(type);
        source.setLicense(license);
        sourceRepository.save(source);
    }
}
