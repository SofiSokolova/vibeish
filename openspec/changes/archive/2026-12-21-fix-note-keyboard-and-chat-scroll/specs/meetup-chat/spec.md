# meetup-chat

## ADDED Requirements

### Requirement: Newest messages in view
The chat SHALL open at its newest messages and follow new ones while the newest are in view, and SHALL leave the person where they are while they read older ones.

#### Scenario: At the newest messages
- **WHEN** new messages come while the newest ones are in view
- **THEN** the chat moves on, so the new ones are in view too

#### Scenario: Reading older messages
- **WHEN** new messages come after the person scrolled up to older ones
- **THEN** the older ones stay where they are on the screen, and the new ones wait at the end of the chat

#### Scenario: Own message
- **WHEN** the person sends a message, also after scrolling up to older ones
- **THEN** the chat moves to that message
