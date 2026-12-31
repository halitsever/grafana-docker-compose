---
title: "promtool: Install It, Check Config and Test Alert Rules"
titleTemplate: false
description: "Get the promtool command for your setup: install it with Homebrew, apt or Docker, check prometheus.yml and rules, and unit test alerts with real output."
headline: "Catching broken Prometheus rules before they ship with promtool"
date: "2026-11-28"
updated: "2026-12-31"
keyword: "promtool"
faq: [{"q": "How do I install promtool?", "a": "On a Mac, brew install prometheus includes it. On Debian 13, apt install promtool. It is also in every Prometheus release archive and in the prom/prometheus Docker image, which needs no install."}, {"q": "What does promtool check config check?", "a": "The prometheus.yml syntax and every rule file it references. On this stack one command validates the config and all eight rules in prometheus/rules/node.yml."}, {"q": "Can promtool test alert rules?", "a": "Yes. promtool test rules reads a test file with input series and expected alerts at given times, evaluates the rules and prints a diff when the expected and actual alerts differ."}]
---

::: v-pre

# Catching broken Prometheus rules before they ship with promtool

<p class="post-meta">By <a href="https://halit.org">Halit Sever</a> · <time datetime="2026-11-28">28 November 2026</time>, updated <time datetime="2026-12-31">31 December 2026</time></p>

<p class="lead">promtool is the command-line tool that ships with Prometheus. It checks configuration and rule files, runs unit tests for alerts and can send queries to a server. This repository runs it in CI on every pull request. This post shows the commands with real output, including a test for the stack's InstanceDown alert.</p>

## Get your command

Pick a job and how you run promtool. The command below changes as you type.

:::

<PromtoolCommand />

::: v-pre

The flags and arguments follow the [promtool reference](https://prometheus.io/docs/prometheus/latest/command-line/promtool/) for v3.16.0.

## Install promtool

promtool has no installer of its own. It comes with Prometheus:

| System | Command |
| --- | --- |
| macOS | `brew install prometheus` |
| Debian 13 | `sudo apt install promtool` |
| Debian 12 | `sudo apt install prometheus` |
| Any, with Docker | nothing, see below |

- **macOS:** the [Homebrew formula](https://formulae.brew.sh/formula/prometheus) installs `prometheus` and `promtool`. The server does not start unless you run `brew services start prometheus`.
- **Debian:** version 13 moved promtool into [its own package](https://packages.debian.org/trixie/promtool), so you no longer need the server on the machine that runs the checks. In version 12 it is part of the `prometheus` package.
- **Windows, or one file only:** download the archive for your system from the [Prometheus download page](https://prometheus.io/download/), unpack it and use the `promtool` file in it. On a Mac with Apple silicon that is the `darwin-arm64` one.

Check it with `promtool --version`. Distribution packages can be older than your server, and an older promtool may reject newer settings.

The outputs below come from running this repository's `prometheus.yml` and `prometheus/rules/node.yml` on Prometheus v3.16.0 with node-exporter v1.12.1 in Docker on 28 November 2026. cAdvisor was not started, so its target shows as down. Values change from machine to machine; the labels and the shape of each result are what to look at.

## Run it from the Docker image

The `prom/prometheus` image contains `promtool`; override the entrypoint:

```bash
docker run --rm --entrypoint promtool prom/prometheus:v3.16.0 --version
# promtool, version 3.16.0 (branch: HEAD, revision: e2e28adeee2c...)
```

Use the same tag as the server so both parse rules the same way. The repository keeps the two in step: the image tag in `docker-compose.yml` and in `.github/workflows/ci.yml` must match.

## Check the config and every rule

This is the command from the repository's CI:

```bash
docker run --rm \
  -v "$PWD/prometheus.yml:/etc/prometheus/prometheus.yml:ro" \
  -v "$PWD/prometheus/rules:/etc/prometheus/rules:ro" \
  --entrypoint promtool prom/prometheus:v3.16.0 \
  check config /etc/prometheus/prometheus.yml
```

`check config` follows `rule_files` and validates each rule file it finds, so new files in `prometheus/rules/` are covered without changing CI. To check only rules:

```text
$ promtool check rules node.yml
Checking node.yml
  SUCCESS: 8 rules found
```

A typo fails with a position:

```text
$ promtool check rules broken.yml
Checking broken.yml
  FAILED:
broken.yml: 5:15: group "broken", rule 1, "Typo": could not parse expression: 1:6: parse error: unexpected end of input
```

The exit code is 1, which is what fails the CI job.

## Unit test an alert

`check` proves a rule parses. It does not prove it fires. [Unit tests](https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/) do. This test feeds a fake `up` series that drops to 0 and expects `InstanceDown` one minute later:

```yaml
rule_files:
  - node.yml

evaluation_interval: 30s

tests:
  - interval: 15s
    input_series:
      - series: 'up{job="node", instance="My Favorite Server Name"}'
        values: '1 1 0 0 0 0 0 0 0 0'
    alert_rule_test:
      - eval_time: 1m
        alertname: InstanceDown
        exp_alerts: []
      - eval_time: 2m
        alertname: InstanceDown
        exp_alerts:
          - exp_labels:
              severity: critical
              job: node
              instance: My Favorite Server Name
            exp_annotations:
              summary: "Instance My Favorite Server Name down"
              description: "My Favorite Server Name has been unreachable for more than 1 minute."
```

`values` are samples 15 seconds apart, so the target goes down at 30 seconds. At one minute the rule is still inside its `for: 1m` and no alert is expected. At two minutes it fires.

```text
$ promtool test rules node_test.yml
Processing test file: node_test.yml
  SUCCESS
```

## Reading a failure

Change the second check to `eval_time: 1m` and the test fails, because the alert is still pending:

```text
  FAILED:
    alertname: InstanceDown, time: 1m,
        exp:[
            0:
              Labels:{alertname="InstanceDown", instance="My Favorite Server Name", job="node", severity="critical"}
              Annotations:{description="My Favorite Server Name has been unreachable for more than 1 minute.", summary="Instance My Favorite Server Name down"}
            ],
        got:[]
```

`got:[]` with a non-empty `exp` almost always means a `for` duration or an `eval_time` that does not line up. The annotations are compared after templating, so the test also catches a broken `$labels` reference. The [template post](/blog/prometheus-alert-rule-templates) explains those.

The repository ships tests like this one in [prometheus/tests/node_test.yml](https://github.com/halitsever/grafana-docker-compose/blob/main/prometheus/tests/node_test.yml), and CI runs them with one more step:

```bash
docker run --rm -v "$PWD/prometheus:/p:ro" --entrypoint promtool prom/prometheus:v3.16.0 \
  test rules /p/tests/node_test.yml
```

The file keeps the tests out of `prometheus/rules/`, because Prometheus loads every `.yml` file there as a rule file.

## Other subcommands

The [promtool reference](https://prometheus.io/docs/prometheus/latest/command-line/promtool/) lists more. Two that help on a small server:

- `promtool query instant http://localhost:9090 'up == 0'` runs a query from the shell.
- `promtool tsdb analyze /prometheus` reports which metrics use the most series, to run inside the container when disk use grows.

Alertmanager has its own checker, `amtool check-config`, which the same CI job runs on `alertmanager/alertmanager.yml`.

## FAQ

### How do I install promtool?

On a Mac, brew install prometheus includes it. On Debian 13, apt install promtool. It is also in every Prometheus release archive and in the prom/prometheus Docker image, which needs no install.

### What does promtool check config check?

The prometheus.yml syntax and every rule file it references. On this stack one command validates the config and all eight rules in prometheus/rules/node.yml.

### Can promtool test alert rules?

Yes. promtool test rules reads a test file with input series and expected alerts at given times, evaluates the rules and prints a diff when the expected and actual alerts differ.

## Related posts

- [Using $labels and $value in Prometheus alert annotations](/blog/prometheus-alert-rule-templates)
- [Alertmanager settings that keep a small server quiet](/blog/alertmanager-best-practices)
- [The PromQL queries you need for one server, on one page](/blog/promql-cheat-sheet)
- [All posts](/blog/)

:::
