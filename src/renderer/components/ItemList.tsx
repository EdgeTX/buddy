import { Flex } from "antd";
import React from "react";
import styled, { css } from "styled-components";

type ListProps = {
  /** Draws a box around the list */
  $bordered?: boolean;
  /** Gives the rows more room, including at the sides */
  $large?: boolean;
};

const Row = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--ant-padding-content-vertical) 0;
  border-bottom: 1px solid var(--ant-color-split);

  &:last-child {
    border-bottom: none;
  }

  @media screen and (max-width: 576px) {
    flex-wrap: wrap;
  }
`;

/**
 * A list of `Item`s. It's based on an antd component so that antd's theme
 * variables are always set for it and its rows.
 */
export const ItemList = styled(Flex).attrs({
  component: "ul",
  vertical: true,
})<ListProps>`
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--ant-color-text);
  font-size: var(--ant-font-size);
  line-height: var(--ant-line-height);

  ${({ $bordered }) =>
    $bordered &&
    css`
      border: 1px solid var(--ant-color-border);
      border-radius: var(--ant-border-radius-lg);

      > ${Row} {
        padding-inline: var(--ant-padding-lg);
      }
    `}

  ${({ $large }) =>
    $large &&
    css`
      > ${Row} {
        padding: var(--ant-padding-content-vertical-lg)
          var(--ant-padding-content-horizontal-lg);
      }
    `}
`;

const Actions = styled.ul<{ $stacked?: boolean }>`
  flex: none;
  margin: 0 0 0 var(--ant-margin-xxl);
  padding: 0;
  font-size: 0;
  list-style: none;

  > li {
    position: relative;
    display: inline-block;
    padding: 0 var(--ant-padding-xs);
    color: var(--ant-color-text-description);
    font-size: var(--ant-font-size);
    text-align: center;

    &:first-child {
      padding-left: 0;
    }

    &:not(:last-child)::after {
      position: absolute;
      top: 50%;
      right: 0;
      width: 1px;
      height: 14px;
      background-color: var(--ant-color-split);
      transform: translateY(-50%);
      content: "";
    }
  }

  @media screen and (max-width: 768px) {
    margin-left: var(--ant-margin-lg);
  }

  ${({ $stacked }) =>
    $stacked &&
    css`
      && {
        margin: var(--ant-padding) 0 0;
      }
    `}
`;

const Details = styled.div<{ $stacked?: boolean }>`
  display: flex;
  flex: 1;
  align-items: flex-start;
  max-width: 100%;
  margin-bottom: ${({ $stacked }) => $stacked && "var(--ant-padding)"};
`;

const Icon = styled.div`
  margin-right: var(--ant-padding);
`;

const Title = styled.div<{ $stacked?: boolean }>`
  font-weight: 500;
  margin-bottom: var(--ant-margin-xxs);

  ${({ $stacked }) =>
    $stacked &&
    css`
      margin-bottom: var(--ant-padding-sm);
      font-size: var(--ant-font-size-lg);
      line-height: var(--ant-line-height-lg);
    `}
`;

const Description = styled.div`
  color: var(--ant-color-text-description);
`;

type ItemProps = Omit<React.ComponentPropsWithoutRef<"li">, "title"> & {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Shown at the end of the row, with a line between them */
  actions?: React.ReactElement[];
  /** Puts the actions below the rest, for narrow screens */
  stacked?: boolean;
};

/** A row in an `ItemList`: a title with its details, or anything else */
export const Item: React.FC<ItemProps> = ({
  icon,
  title,
  description,
  actions = [],
  stacked,
  children,
  style,
  ...rest
}) => (
  // eslint-disable-next-line react/jsx-props-no-spreading
  <Row style={stacked ? { ...style, display: "block" } : style} {...rest}>
    {title && (
      <Details $stacked={stacked}>
        {icon && <Icon>{icon}</Icon>}
        <div style={{ flex: "1 0", width: 0 }}>
          <Title $stacked={stacked}>{title}</Title>
          {description && <Description>{description}</Description>}
        </div>
      </Details>
    )}
    {children}
    {actions.length > 0 && (
      <Actions $stacked={stacked}>
        {actions.map((action, index) => (
          <li key={action.key ?? index}>{action}</li>
        ))}
      </Actions>
    )}
  </Row>
);
