package ru.gosdokrf.documentru.service;

import org.springframework.stereotype.Service;
import ru.gosdokrf.documentru.dto.Dtos;
import ru.gosdokrf.documentru.model.Source;
import ru.gosdokrf.documentru.model.SyncLog;
import ru.gosdokrf.documentru.repo.ChatRepository;
import ru.gosdokrf.documentru.repo.ChatMessageRepository;
import ru.gosdokrf.documentru.repo.DocumentTemplateRepository;
import ru.gosdokrf.documentru.repo.LegalDocumentRepository;
import ru.gosdokrf.documentru.repo.SourceRepository;
import ru.gosdokrf.documentru.repo.SyncLogRepository;
import ru.gosdokrf.documentru.repo.UserRepository;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

@Service
public class StatsService {

    private final LegalDocumentRepository legalDocumentRepository;
    private final DocumentTemplateRepository templateRepository;
    private final SourceRepository sourceRepository;
    private final SyncLogRepository syncLogRepository;
    private final UserRepository userRepository;
    private final ChatRepository chatRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final IngestionService ingestionService;
    private final ChatService chatService;

    public StatsService(LegalDocumentRepository legalDocumentRepository,
                        DocumentTemplateRepository templateRepository,
                        SourceRepository sourceRepository,
                        SyncLogRepository syncLogRepository,
                        UserRepository userRepository,
                        ChatRepository chatRepository,
                        ChatMessageRepository chatMessageRepository,
                        IngestionService ingestionService,
                        ChatService chatService) {
        this.legalDocumentRepository = legalDocumentRepository;
        this.templateRepository = templateRepository;
        this.sourceRepository = sourceRepository;
        this.syncLogRepository = syncLogRepository;
        this.userRepository = userRepository;
        this.chatRepository = chatRepository;
        this.chatMessageRepository = chatMessageRepository;
        this.ingestionService = ingestionService;
        this.chatService = chatService;
    }

    public Dtos.PublicStats publicStats() {
        ZoneId zone = ZoneId.systemDefault();
        Instant startOfDay = LocalDate.now(zone).atStartOfDay(zone).toInstant();
        Instant startOfMonth = LocalDate.now(zone).with(TemporalAdjusters.firstDayOfMonth()).atStartOfDay(zone).toInstant();
        SyncLog last = syncLogRepository.findFirstByOrderByStartedAtDesc().orElse(null);
        return new Dtos.PublicStats(
                legalDocumentRepository.count(),
                templateRepository.countByActiveTrue(),
                sourceRepository.count(),
                legalDocumentRepository.countCreatedSince(startOfDay),
                legalDocumentRepository.countCreatedSince(startOfMonth),
                templateRepository.sumUseCount(),
                last == null ? null : last.getStartedAt(),
                last == null ? null : last.getStatus().name()
        );
    }

    public List<Dtos.SourceDto> sources() {
        return sourceRepository.findAllByOrderByCreatedAtAsc().stream().map(this::toSourceDto).toList();
    }

    public List<Dtos.SyncLogDto> syncLogs() {
        return syncLogRepository.findTop25ByOrderByStartedAtDesc().stream().map(this::toLogDto).toList();
    }

    public Dtos.AdminOverview overview() {
        Dtos.PublicStats stats = publicStats();
        List<Dtos.SourceDto> sources = sources();
        List<Dtos.SyncLogDto> logs = syncLogs();
        long open = chatRepository.findAll().stream().filter(c -> c.getStatus().name().equals("OPEN")).count();
        return new Dtos.AdminOverview(
                stats,
                userRepository.count(),
                open,
                chatRepository.count(),
                chatMessageRepository.countAllUnreadForStaff(),
                ingestionService.isRunning(),
                logs,
                sources
        );
    }

    public Dtos.SourceDto toSourceDto(Source s) {
        return new Dtos.SourceDto(
                s.getId(), s.getCode(), s.getName(), s.getDescription(), s.getUrl(), s.getType().name(), s.getLicense(),
                s.getLastSyncedAt(), s.getLastStatus(), s.getLastMessage(),
                legalDocumentRepository.countBySourceId(s.getId())
        );
    }

    public Dtos.SyncLogDto toLogDto(SyncLog l) {
        long duration = 0;
        if (l.getStartedAt() != null) {
            Instant end = l.getFinishedAt() == null ? Instant.now() : l.getFinishedAt();
            duration = Math.max(0, Duration.between(l.getStartedAt(), end).toMillis());
        }
        return new Dtos.SyncLogDto(
                l.getId(), l.getSourceCode(), l.getTriggerType(), l.getStartedAt(), l.getFinishedAt(),
                l.getStatus(), l.getInsertedCount(), l.getUpdatedCount(), l.getMessage(), duration
        );
    }
}
