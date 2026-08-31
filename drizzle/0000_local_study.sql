CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`question_ids` text NOT NULL,
	`current_question_index` integer DEFAULT 0 NOT NULL,
	`elapsed_seconds` integer DEFAULT 0 NOT NULL,
	`score` integer,
	`total_questions` integer NOT NULL,
	`started_at` integer NOT NULL,
	`submitted_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "attempts_mode_check" CHECK(`mode` IN ('practice', 'mock')),
	CONSTRAINT "attempts_status_check" CHECK(`status` IN ('in_progress', 'submitted')),
	CONSTRAINT "attempts_current_question_index_check" CHECK(`current_question_index` >= 0),
	CONSTRAINT "attempts_elapsed_seconds_check" CHECK(`elapsed_seconds` >= 0),
	CONSTRAINT "attempts_total_questions_check" CHECK(`total_questions` > 0),
	CONSTRAINT "attempts_score_check" CHECK(`score` IS NULL OR (`score` >= 0 AND `score` <= `total_questions`))
);
--> statement-breakpoint
CREATE INDEX `attempts_status_mode_updated_idx` ON `attempts` (`status`,`mode`,`updated_at`);
--> statement-breakpoint
CREATE TABLE `attempt_answers` (
	`attempt_id` text NOT NULL,
	`question_id` text NOT NULL,
	`selected_choice` integer NOT NULL,
	`correct_choice` integer,
	`is_correct` integer,
	`explanation` text,
	`answered_at` integer NOT NULL,
	`checked_at` integer,
	PRIMARY KEY(`attempt_id`, `question_id`),
	FOREIGN KEY (`attempt_id`) REFERENCES `attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "attempt_answers_selected_choice_check" CHECK(`selected_choice` BETWEEN 1 AND 4),
	CONSTRAINT "attempt_answers_correct_choice_check" CHECK(`correct_choice` IS NULL OR `correct_choice` BETWEEN 1 AND 4),
	CONSTRAINT "attempt_answers_is_correct_check" CHECK(`is_correct` IS NULL OR `is_correct` IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `attempt_answers_question_idx` ON `attempt_answers` (`question_id`);
